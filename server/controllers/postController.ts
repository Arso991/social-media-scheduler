import { Request, Response } from "express";
import { cloudinary } from "../config/cloudinary.js";
import { Generation } from "../models/Generation.js";
import { isValidObjectId, Types } from "mongoose";
import { Post } from "../models/Post.js";
import { assetFromUrl } from "../utils/cloudinaryAssets.js";
import { AIUnavailableError, cleanTone, generateJSON } from "../services/ai/textModel.js";
import { generateAIImage, isAIImageConfigured } from "../services/images/cloudflare.js";
import { AI_FOLDER, storeBuffer } from "../services/images/storage.js";
import { QuotaExceededError, withQuota } from "../services/aiQuota.js";
import { authorContext } from "../services/ai/businessContext.js";
import { toEnglishImagePrompt } from "../services/ai/imagePrompt.js";
import { cleanVariants, VARIANT_PLATFORMS, VariantsError } from "../services/variants.js";
import { parseSchedule, ScheduleError } from "../services/postSchedule.js";

// A client may only create or move posts between these two; the scheduler
// owns every other status.
const CLIENT_STATUSES = ["draft", "scheduled"];
// What can still change: not while publishing, not once published.
const EDITABLE_STATUSES: ("draft" | "scheduled" | "failed")[] = ["draft", "scheduled", "failed"];

// Instagram publishes images only: a post going there must have one before it
// can be scheduled (drafts may wait for theirs).
export const INSTAGRAM_NEEDS_IMAGE = "Instagram exige une image : ajoutez-en une, ou retirez Instagram des réseaux";
const missingInstagramImage = (platforms: unknown, status: unknown, mediaUrl: unknown) =>
  status !== "draft" && Array.isArray(platforms) && platforms.includes("instagram") && !mediaUrl;

const GENERATIONS_PAGE = 12;
const MAX_GENERATIONS_PAGE = 50;
const ALREADY_SCHEDULED = "Cette génération est déjà programmée";

// Scheduled while one of the posts made from it still exists
const isScheduled = async (generation: { posts?: unknown[] }): Promise<boolean> =>
  Boolean(generation.posts?.length) && Boolean(await Post.exists({ _id: { $in: generation.posts } }));

// Link posts to a generation unless another request linked some meanwhile:
// the list must still be the one read (links to deleted posts included).
const reservePosts = async (generation: any, ids: unknown[]): Promise<boolean> => {
  const seen = generation.posts ?? [];
  const unchanged = seen.length ? { posts: seen } : { $or: [{ posts: { $size: 0 } }, { posts: { $exists: false } }] };
  const { modifiedCount } = await Generation.updateOne({ _id: generation._id, ...unchanged }, { $set: { posts: ids } });
  return modifiedCount === 1;
};

// Platforms arrive as an array (JSON body) or, from a FormData, as a
// stringified JSON array or a comma-separated string.
const parsePlatforms = (platforms: unknown) => {
  if (typeof platforms !== "string") return platforms;
  try {
    return JSON.parse(platforms);
  } catch {
    return platforms.split(",");
  }
};

// How each network's version is written (the model is asked for 260
// characters on X so the hashtags still fit in its 280)
const NETWORK_RULES: Record<string, string> = {
  linkedin: "about 1200 to 2000 characters, professional, short paragraphs, 3 to 5 relevant hashtags at the end",
  instagram: "about 600 to 1500 characters, a hook in the very first line, emojis, airy layout with line breaks, 5 to 10 relevant hashtags",
  facebook: "about 400 to 900 characters, conversational, 1 or 2 hashtags",
  twitter: "260 characters at most in total, hashtags included (X refuses more than 280), 1 or 2 hashtags",
};

// What every post is: the author sharing what they know, never an advert
// unless the request itself asks for one
const WRITING_RULES = `Write as the author sharing what they know with their community: develop the topic with substance (explanations, concrete examples, practical advice the reader can use), not a teaser.
No sales pitch: do not offer the author's services, do not invite readers to hire, contact or buy from them, and do not end with a call to action such as "contactez-moi" or "faisons…", unless the request itself asks to promote something. A natural question to the readers is fine.`

// The networks a version is asked for: known ones, each once, in order
const askedPlatforms = (value: unknown): string[] =>
  Array.isArray(value)
    ? [...new Set(value.filter((p): p is string => (VARIANT_PLATFORMS as readonly string[]).includes(p)))]
    : [];

// Generate a post, and optionally an AI image to go with it
// POST /api/posts/generate  { prompt, tone?, generateImage?, platforms? }
export const generatePost = async (
  req: Request & { user?: any },
  res: Response,
): Promise<void> => {
  try {
    const { prompt, generateImage } = req.body ?? {};
    if (typeof prompt !== "string" || !prompt.trim()) {
      res.status(400).json({ message: "Décrivez le post à rédiger" });
      return;
    }
    const tone = cleanTone(req.body?.tone);

    const platforms = askedPlatforms(req.body?.platforms);
    const request = `Write ${platforms.length ? "social media posts" : "a social media post"} based on this request: """${prompt.trim().slice(0, 2000)}""".
Tone: ${tone}.
${WRITING_RULES}
${authorContext(req.user.business)}`;
    const imageFields = `"imagePrompt": a precise description in French, 1 or 2 sentences, of a photo that would go with the post (subject, place, colours, mood; no text in the image), "imageKeywords": 2 or 3 simple French keywords to search a stock photo for this post`;

    const draft = await withQuota(req.user._id, "text", () => generateJSON(
      platforms.length
        ? `${request}
Write one version of the post for each of these networks, following its rules:
${platforms.map((p) => `- "${p}": ${NETWORK_RULES[p]}`).join("\n")}
Write every version in French, unless the request explicitly asks for another language.
Answer with JSON only: {"variants": {${platforms.map((p) => `"${p}": the ${p} version`).join(", ")}}, ${imageFields}}`
        : `${request}
About 600 to 1200 characters. Include 2 to 4 relevant hashtags.
Write the post in French, unless the request explicitly asks for another language.
Answer with JSON only: {"content": the post, ${imageFields}}`,
      (raw: any) => {
        let content = typeof raw?.content === "string" ? raw.content.trim() : "";
        const variants: Record<string, string> = {};
        // A network the model left out uses the main text; none at all is a failed answer
        for (const platform of platforms) {
          const text = raw?.variants?.[platform];
          if (typeof text === "string" && text.trim()) variants[platform] = text.trim();
        }
        if (platforms.length) {
          const first = platforms.find((p) => variants[p]);
          if (!first) throw new Error("no version");
          content = variants[first];
        }
        if (!content) throw new Error("empty post");
        return {
          content,
          variants,
          imagePrompt: typeof raw.imagePrompt === "string" ? raw.imagePrompt : prompt,
          imageKeywords: Array.isArray(raw.imageKeywords)
            ? raw.imageKeywords.filter((k: unknown) => typeof k === "string").join(" ")
            : typeof raw.imageKeywords === "string"
              ? raw.imageKeywords
              : "",
        };
      },
    ));

    // The image is a bonus: without it, the user can still pick a free photo.
    let mediaUrl: string | undefined;
    let imageError: string | undefined;
    if (generateImage) {
      if (!isAIImageConfigured()) {
        imageError = "La création d'images par IA n'est pas configurée : choisissez une photo libre.";
      } else {
        try {
          mediaUrl = await withQuota(req.user._id, "image", async () =>
            storeBuffer(await generateAIImage(await toEnglishImagePrompt(draft.imagePrompt)), AI_FOLDER),
          );
        } catch (error: any) {
          if (error instanceof QuotaExceededError) {
            imageError = error.message;
          } else {
            console.error("Image IA : échec", error?.response?.status, error?.message);
            imageError = "L'image n'a pas pu être créée (quota du jour atteint ?) : choisissez une photo libre.";
          }
        }
      }
    }

    const generation = await Generation.create({
      user: req.user._id,
      prompt,
      content: draft.content,
      platforms,
      variants: draft.variants,
      mediaUrl,
      mediaType: mediaUrl ? "image" : undefined,
      tone,
      imagePrompt: draft.imagePrompt,
      imageKeywords: draft.imageKeywords,
    });

    res.json({ ...generation.toJSON(), imageError });
  } catch (error: any) {
    if (error instanceof QuotaExceededError) {
      res.status(429).json({ message: error.message });
      return;
    }
    if (error instanceof AIUnavailableError) {
      res.status(503).json({ message: error.message });
      return;
    }
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// Get generations
// GET /api/posts/generations
export const getGenerations = async (
  req: Request & { user?: any },
  res: Response,
): Promise<void> => {
  try {
    // A page at a time, newest first: `before` is the id of the last one shown
    const asked = Number(req.query.limit);
    const limit = Number.isInteger(asked) && asked > 0 ? Math.min(asked, MAX_GENERATIONS_PAGE) : GENERATIONS_PAGE;
    const before = String(req.query.before ?? "");
    const filter: Record<string, unknown> = { user: req.user._id };
    const [generations, total] = await Promise.all([
      // With the posts made from each one (those deleted since are left out)
      Generation.find(isValidObjectId(before) ? { ...filter, _id: { $lt: before } } : filter)
        .sort({ _id: -1 })
        .limit(limit)
        .populate("posts", "content variants platforms status scheduledFor publishedAt mediaUrl mediaType"),
      Generation.countDocuments(filter),
    ]);
    res.set("X-Total-Count", String(total));
    res.json(generations);
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// Save the edited text of a generation before it is scheduled
// PATCH /api/posts/generations/:id  { content?, variants? }
export const updateGeneration = async (
  req: Request & { user?: any },
  res: Response,
): Promise<void> => {
  try {
    const generation = isValidObjectId(String(req.params.id))
      ? await Generation.findOne({ _id: String(req.params.id), user: req.user._id })
      : null;
    if (!generation) {
      res.status(404).json({ message: "Génération introuvable" });
      return;
    }
    // Once scheduled, the post is what gets published: it is edited instead
    if (await isScheduled(generation)) {
      res.status(409).json({ message: ALREADY_SCHEDULED });
      return;
    }
    const { content, variants, mediaUrl, mediaByPlatform } = req.body ?? {};
    // Only media stored by us (stock copies, AI images, uploads), or null to remove it
    if (mediaUrl !== undefined && mediaUrl !== null && !assetFromUrl(mediaUrl)) {
      res.status(400).json({ message: "Image invalide" });
      return;
    }
    // Per network: an image of ours, or null to go back to the common one
    if (
      mediaByPlatform !== undefined &&
      (typeof mediaByPlatform !== "object" ||
        mediaByPlatform === null ||
        Array.isArray(mediaByPlatform) ||
        Object.entries(mediaByPlatform).some(
          ([platform, url]) =>
            !(VARIANT_PLATFORMS as readonly string[]).includes(platform) || (url !== null && (typeof url !== "string" || !assetFromUrl(url))),
        ))
    ) {
      res.status(400).json({ message: "Image invalide" });
      return;
    }
    const previousMedia = [generation.mediaUrl, ...(generation.mediaByPlatform?.values() ?? [])];
    if (mediaByPlatform) {
      for (const [platform, url] of Object.entries(mediaByPlatform as Record<string, string | null>)) {
        if (url) generation.set(`mediaByPlatform.${platform}`, url);
        else generation.set(`mediaByPlatform.${platform}`, undefined);
      }
    }
    if (mediaUrl) {
      generation.mediaUrl = mediaUrl;
      generation.mediaType = assetFromUrl(mediaUrl)!.resourceType === "video" ? "video" : "image";
    } else if (mediaUrl === null) {
      generation.set("mediaUrl", undefined);
      generation.set("mediaType", undefined);
    }
    if (content !== undefined) {
      if (typeof content !== "string" || !content.trim()) {
        res.status(400).json({ message: "Le texte ne peut pas être vide" });
        return;
      }
      generation.content = content.trim();
    }
    if (variants !== undefined) {
      // Networks ticked after the generation can get a version too
      const keys = variants && typeof variants === "object" ? Object.keys(variants) : [];
      const networks = [...new Set([...(generation.platforms ?? []), ...keys])].filter((p) =>
        (VARIANT_PLATFORMS as readonly string[]).includes(p),
      );
      generation.set("variants", cleanVariants(variants, networks));
    }
    await generation.save();
    const kept = new Set([generation.mediaUrl, ...(generation.mediaByPlatform?.values() ?? [])]);
    for (const url of new Set(previousMedia)) if (url && !kept.has(url)) await freeMediaIfUnused(url);
    res.json(generation);
  } catch (error: any) {
    const status = error instanceof VariantsError ? 400 : 500;
    res.status(status).json({ message: error?.message || "Server error" });
  }
};

// Free a media of ours once no post nor AI generation uses it any more
const freeMediaIfUnused = async (mediaUrl?: string | null): Promise<void> => {
  const asset = assetFromUrl(mediaUrl);
  if (!asset) return;
  const [post, generation] = await Promise.all([
    Post.exists({ mediaUrl }),
    Generation.exists({
      $or: [{ mediaUrl }, ...VARIANT_PLATFORMS.map((p) => ({ [`mediaByPlatform.${p}`]: mediaUrl }))],
    }),
  ]);
  if (post || generation) return;
  cloudinary.uploader
    .destroy(asset.publicId, { resource_type: asset.resourceType })
    .catch((error: any) => console.error("Cloudinary : échec de suppression", error?.message));
};

// Delete a generation never scheduled (or whose post was deleted)
// DELETE /api/posts/generations/:id
export const deleteGeneration = async (
  req: Request & { user?: any },
  res: Response,
): Promise<void> => {
  try {
    const generation = isValidObjectId(String(req.params.id))
      ? await Generation.findOne({ _id: String(req.params.id), user: req.user._id })
      : null;
    if (!generation) {
      res.status(404).json({ message: "Génération introuvable" });
      return;
    }
    // Once scheduled, the post is what gets deleted
    if (await isScheduled(generation)) {
      res.status(409).json({ message: ALREADY_SCHEDULED });
      return;
    }
    await generation.deleteOne();
    for (const url of new Set([generation.mediaUrl, ...(generation.mediaByPlatform?.values() ?? [])])) {
      await freeMediaIfUnused(url);
    }
    res.status(204).end();
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// Get posts
// GET /api/posts
export const getPosts = async (
  req: Request & { user?: any },
  res: Response,
): Promise<void> => {
  try {
    // Optional window, e.g. the month shown by the calendar
    const filter: Record<string, unknown> = { user: req.user._id };
    const from = req.query.from ? new Date(String(req.query.from)) : null;
    const to = req.query.to ? new Date(String(req.query.to)) : null;
    if ((from && isNaN(from.getTime())) || (to && isNaN(to.getTime()))) {
      res.status(400).json({ message: "Période invalide" });
      return;
    }
    if (from || to) {
      filter.scheduledFor = { ...(from && { $gte: from }), ...(to && { $lt: to }) };
    }
    const posts = await Post.find(filter).sort({ scheduledFor: 1 });
    res.json(posts);
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// Schedule posts
// POST /api/posts
export const schedulePost = async (
  req: Request & { user?: any },
  res: Response,
): Promise<void> => {
  // A file sent with a request that is then refused must not stay stored
  let uploaded: string | undefined;
  const freeUpload = () => freeMediaIfUnused(uploaded);
  try {
    const { content, platforms, scheduledFor, status, generationId } = req.body;
    // One date per network: one post per network, all created by this request
    const schedule = parseSchedule(req.body.schedule);
    const parsedPlatforms = schedule ? schedule.map((e) => e.platform) : parsePlatforms(platforms);
    const variants = cleanVariants(req.body.variants, Array.isArray(parsedPlatforms) ? parsedPlatforms : []);
    if (status !== undefined && !CLIENT_STATUSES.includes(status)) {
      res.status(400).json({ message: "Statut invalide" });
      return;
    }

    // Scheduled from an AI generation: one post per generation
    let generation = null;
    if (generationId) {
      generation = isValidObjectId(String(generationId))
        ? await Generation.findOne({ _id: String(generationId), user: req.user._id })
        : null;
      if (!generation) {
        res.status(404).json({ message: "Génération introuvable" });
        return;
      }
      if (await isScheduled(generation)) {
        res.status(409).json({ message: ALREADY_SCHEDULED });
        return;
      }
    }

    // An image already chosen (stock copy, AI image) must be one of ours: a
    // link to anywhere else would be published as is. Its type comes from its
    // own address, not from what the client says.
    let mediaUrl: string | undefined;
    let mediaType: "image" | "video" | undefined;
    if (!req.file && req.body.mediaUrl) {
      const asset = assetFromUrl(req.body.mediaUrl);
      if (!asset) {
        res.status(400).json({ message: "Image invalide" });
        return;
      }
      mediaUrl = req.body.mediaUrl;
      mediaType = asset.resourceType === "video" ? "video" : "image";
    }

    if (req.file) {
      const result = await new Promise<any>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { resource_type: "auto", folder: "social-scheduler" },
          (error, result) => {
            if (error) reject(error);
            else resolve(result);
          },
        );
        stream.end(req.file!.buffer);
      });

      mediaUrl = result.secure_url;
      uploaded = mediaUrl;
      mediaType = result.resource_type === "image" ? "image" : "video";
    }

    if (schedule) {
      const typeOf = (url: string) => (assetFromUrl(url)?.resourceType === "video" ? "video" : "image");
      const docs = schedule.map((entry) => {
        const media = entry.mediaUrl ?? mediaUrl;
        return {
          _id: new Types.ObjectId(),
          user: req.user._id,
          content,
          variants: variants[entry.platform] ? { [entry.platform]: variants[entry.platform] } : {},
          platforms: [entry.platform],
          mediaUrl: media,
          mediaType: entry.mediaUrl ? typeOf(entry.mediaUrl) : mediaType,
          scheduledFor: entry.scheduledFor,
          status,
        };
      });
      if (docs.some((d) => missingInstagramImage(d.platforms, status, d.mediaUrl))) {
        await freeUpload();
        res.status(400).json({ message: INSTAGRAM_NEEDS_IMAGE });
        return;
      }
      // Checked before anything is written, so a refusal leaves nothing behind
      await Promise.all(docs.map((d) => new Post(d).validate()));
      const ids = docs.map((d) => d._id);
      // Written first, then linked: of two requests at once, the one that
      // links second takes its posts back (like the single post below)
      const created = await Post.insertMany(docs);
      if (generation && !(await reservePosts(generation, ids))) {
        await Post.deleteMany({ _id: { $in: ids } });
        await freeUpload();
        res.status(409).json({ message: ALREADY_SCHEDULED });
        return;
      }
      res.status(201).json(created);
      return;
    }

    if (missingInstagramImage(parsedPlatforms, status, mediaUrl)) {
      await freeUpload();
      res.status(400).json({ message: INSTAGRAM_NEEDS_IMAGE });
      return;
    }

    const post = await Post.create({
      user: req.user._id,
      content,
      variants,
      platforms: parsedPlatforms,
      mediaUrl,
      mediaType,
      scheduledFor,
      status,
    });

    if (generation) {
      // Atomic: of two requests at once, only one links its post
      if (!(await reservePosts(generation, [post._id]))) {
        await post.deleteOne();
        await freeUpload();
        res.status(409).json({ message: ALREADY_SCHEDULED });
        return;
      }
    }

    res.status(201).json(post);
  } catch (error: any) {
    await freeUpload().catch(() => {});
    // Invalid input (unknown platform, missing field…) is the client's error.
    const status =
      error?.name === "ValidationError" || error instanceof VariantsError || error instanceof ScheduleError ? 400 : 500;
    res.status(status).json({ message: error?.message || "Server error" });
  }
};

// Edit a post that has not been published yet
// PATCH /api/posts/:id  { content?, platforms?, scheduledFor?, status? }
export const updatePost = async (
  req: Request & { user?: any },
  res: Response,
): Promise<void> => {
  try {
    if (!isValidObjectId(String(req.params.id))) {
      res.status(404).json({ message: "Post introuvable" });
      return;
    }
    const { content, platforms, scheduledFor, status, mediaUrl, variants } = req.body ?? {};
    if (status !== undefined && !CLIENT_STATUSES.includes(status)) {
      res.status(400).json({ message: "Statut invalide" });
      return;
    }
    // Only media stored by us (uploads, stock copies, AI images), or null to remove it
    if (mediaUrl !== undefined && mediaUrl !== null && !assetFromUrl(mediaUrl)) {
      res.status(400).json({ message: "Image invalide" });
      return;
    }

    const existing = await Post.findOne({ _id: String(req.params.id), user: req.user._id });
    if (!existing) {
      res.status(404).json({ message: "Post introuvable" });
      return;
    }

    const changes: Record<string, unknown> = {};
    if (content !== undefined) changes.content = content;
    if (platforms !== undefined) changes.platforms = parsePlatforms(platforms);
    // Versions follow the networks: a network taken off loses its version
    if (variants !== undefined || platforms !== undefined) {
      const nextPlatforms = (changes.platforms ?? existing.platforms) as unknown;
      changes.variants = cleanVariants(
        variants !== undefined ? variants : Object.fromEntries(existing.variants ?? []),
        Array.isArray(nextPlatforms) ? nextPlatforms : [],
      );
    }
    if (scheduledFor !== undefined) changes.scheduledFor = scheduledFor;
    const unset: Record<string, ""> = { error: "" };
    if (mediaUrl) {
      changes.mediaUrl = mediaUrl;
      changes.mediaType = assetFromUrl(mediaUrl)!.resourceType === "video" ? "video" : "image";
    } else if (mediaUrl === null) {
      unset.mediaUrl = "";
      unset.mediaType = "";
    }
    // Editing a failed post puts it back in the queue unless told otherwise
    changes.status = status ?? (existing.status === "failed" ? "scheduled" : existing.status);

    const nextMedia = mediaUrl === undefined ? existing.mediaUrl : mediaUrl;
    if (missingInstagramImage(changes.platforms ?? existing.platforms, changes.status, nextMedia)) {
      res.status(400).json({ message: INSTAGRAM_NEEDS_IMAGE });
      return;
    }

    // Atomic with the scheduler: if it claimed the post meanwhile, nothing changes.
    const post = await Post.findOneAndUpdate(
      { _id: existing._id, status: { $in: EDITABLE_STATUSES } },
      { $set: changes, $unset: unset },
      { returnDocument: "after", runValidators: true },
    );
    if (!post) {
      res.status(409).json({
        message: "Ce post est en cours de publication ou déjà publié : il ne peut plus être modifié",
      });
      return;
    }
    if (existing.mediaUrl && existing.mediaUrl !== post.mediaUrl) await freeMediaIfUnused(existing.mediaUrl);
    res.json(post);
  } catch (error: any) {
    const status =
      ["ValidationError", "CastError"].includes(error?.name) || error instanceof VariantsError ? 400 : 500;
    res.status(status).json({ message: error?.message || "Server error" });
  }
};

// Delete a post (a published one only leaves the history: it stays online)
// DELETE /api/posts/:id
export const deletePost = async (
  req: Request & { user?: any },
  res: Response,
): Promise<void> => {
  try {
    if (!isValidObjectId(String(req.params.id))) {
      res.status(404).json({ message: "Post introuvable" });
      return;
    }
    const post = await Post.findOneAndDelete({
      _id: String(req.params.id),
      user: req.user._id,
      status: { $ne: "publishing" },
    });
    if (!post) {
      const exists = await Post.exists({ _id: String(req.params.id), user: req.user._id });
      res
        .status(exists ? 409 : 404)
        .json({ message: exists ? "Ce post est en cours de publication" : "Post introuvable" });
      return;
    }

    // Its generation can be scheduled again
    await Generation.updateMany({ posts: post._id }, { $pull: { posts: post._id } });

    await freeMediaIfUnused(post.mediaUrl);
    res.status(204).end();
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};

// Give each network of a post not yet published its own post and date
// POST /api/posts/:id/split  { schedule: [{ platform, scheduledFor, mediaUrl? }] }
export const splitPost = async (req: Request & { user?: any }, res: Response): Promise<void> => {
  try {
    const existing = isValidObjectId(String(req.params.id))
      ? await Post.findOne({ _id: String(req.params.id), user: req.user._id })
      : null;
    if (!existing) {
      res.status(404).json({ message: "Post introuvable" });
      return;
    }
    if (!EDITABLE_STATUSES.includes(existing.status as any)) {
      res.status(409).json({ message: "Ce post est en cours de publication ou déjà publié : il ne peut plus être modifié" });
      return;
    }
    const schedule = parseSchedule(req.body?.schedule) ?? [];
    const current = [...existing.platforms].sort().join();
    if (existing.platforms.length < 2 || schedule.map((e) => e.platform).sort().join() !== current) {
      res.status(400).json({ message: "Indiquez une date pour chacun des réseaux du post" });
      return;
    }

    const status = existing.status === "failed" ? "scheduled" : existing.status;
    const variants = Object.fromEntries(existing.variants ?? []);
    const versionOf = (platform: string) => (variants[platform] ? { [platform]: variants[platform] } : {});
    const mediaOf = (entry: (typeof schedule)[number]) => entry.mediaUrl ?? existing.mediaUrl;
    if (schedule.some((e) => missingInstagramImage([e.platform], status, mediaOf(e)))) {
      res.status(400).json({ message: INSTAGRAM_NEEDS_IMAGE });
      return;
    }
    const typeOf = (url?: string | null) =>
      url === existing.mediaUrl ? existing.mediaType : assetFromUrl(url)?.resourceType === "video" ? "video" : "image";

    const [first, ...others] = schedule;
    const docs = others.map((entry) => ({
      _id: new Types.ObjectId(),
      user: req.user._id,
      content: existing.content,
      variants: versionOf(entry.platform),
      platforms: [entry.platform],
      mediaUrl: mediaOf(entry),
      mediaType: typeOf(mediaOf(entry)),
      scheduledFor: entry.scheduledFor,
      status,
      campaign: existing.campaign,
      campaignPhase: existing.campaignPhase,
    }));
    await Promise.all(docs.map((d) => new Post(d).validate()));

    // Atomic with the scheduler: if it claimed the post meanwhile, nothing changes
    const firstMedia = mediaOf(first);
    const post = await Post.findOneAndUpdate(
      { _id: existing._id, status: { $in: EDITABLE_STATUSES } },
      {
        $set: {
          platforms: [first.platform],
          variants: versionOf(first.platform),
          scheduledFor: first.scheduledFor,
          status,
          ...(firstMedia && { mediaUrl: firstMedia, mediaType: typeOf(firstMedia) }),
        },
        $unset: { error: "" },
      },
      { returnDocument: "after" },
    );
    if (!post) {
      res.status(409).json({ message: "Ce post est en cours de publication ou déjà publié : il ne peut plus être modifié" });
      return;
    }
    let created;
    try {
      created = await Post.insertMany(docs);
    } catch (error) {
      // Put the post back as it was: nothing is left half split
      await Post.deleteMany({ _id: { $in: docs.map((d) => d._id) } });
      // (only while it is still editable: never over the scheduler's claim)
      await Post.replaceOne({ _id: existing._id, status: { $in: EDITABLE_STATUSES } }, existing.toObject());
      throw error;
    }
    await Generation.updateMany({ posts: existing._id }, { $push: { posts: { $each: docs.map((d) => d._id) } } });
    if (existing.mediaUrl && existing.mediaUrl !== post.mediaUrl) await freeMediaIfUnused(existing.mediaUrl);
    res.json([post, ...created]);
  } catch (error: any) {
    const status = ["ValidationError", "CastError"].includes(error?.name) || error instanceof ScheduleError ? 400 : 500;
    res.status(status).json({ message: error?.message || "Server error" });
  }
};
