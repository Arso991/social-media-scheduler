import api from "../api/axios";
import type { PickedImage } from "../components/ImagePicker";

// Store an image of the user's before any post exists
export const uploadImage = async (file: File): Promise<PickedImage> => {
  const form = new FormData();
  form.append("media", file);
  const { data } = await api.post("/api/images/upload", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
};
