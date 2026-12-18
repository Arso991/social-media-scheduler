// A post's figures on one network. `null`: not known (permission not granted
// yet, or the network has no such figure), never a made-up zero.
export type PostMetrics = {
  views: number | null;
  reactions: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
};

// The value of one insights metric, or null
export const insightValue = (data: any, name?: string): number | null => {
  const entry = name ? data?.data?.find((d: any) => d?.name === name) : data?.data?.[0];
  const value = entry?.values?.[0]?.value;
  return typeof value === "number" ? value : null;
};

// An insights read that will keep failing the same way: permission not
// granted (10, 200-299) or a metric this post does not have (100). Its figures
// are then unknown. Any other error (rate limit, Meta down) is passing: the
// read fails so the figures already saved are kept.
export const insightsUnavailable = (err: any): boolean => {
  const code = err?.response?.data?.error?.code;
  return code === 10 || code === 100 || (code >= 200 && code <= 299);
};
