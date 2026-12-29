import { api } from "./api";

export async function signOut() {
  await api.logout();
  // The next person at this browser should not see the questions.
  sessionStorage.clear();
  window.location.assign("/login");
}
