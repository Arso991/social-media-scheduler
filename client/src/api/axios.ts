import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
});

// A user already signed in sends their token from the very first request.
// AuthContext keeps it up to date, but only after its first render: by then
// the page's own requests have left without it and come back 401.
const storedToken = typeof localStorage !== "undefined" ? localStorage.getItem("token") : null;
if (storedToken) api.defaults.headers.common["Authorization"] = `Bearer ${storedToken}`;

export default api;
