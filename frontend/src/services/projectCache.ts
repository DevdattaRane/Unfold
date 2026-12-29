// Keeps the data of the open project, so changing views does not download it again.
let openProject = "";
const requests = new Map<string, Promise<unknown>>();

export const projectKeyFor = (repoId: string, version?: string | null) => `${repoId}:${version ?? "original"}`;

/** projectKey changes when another project is opened or the project is analyzed again. */
export function cached<T>(projectKey: string, name: string, load: () => Promise<T>): Promise<T> {
  if (projectKey !== openProject) {
    requests.clear();
    openProject = projectKey;
  }
  const saved = requests.get(name) as Promise<T> | undefined;
  if (saved) return saved;
  const request = load();
  requests.set(name, request);
  request.catch(() => {
    if (requests.get(name) === request) requests.delete(name);
  });
  return request;
}
