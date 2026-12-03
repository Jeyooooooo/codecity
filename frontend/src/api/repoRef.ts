export interface RepoRef {
  owner: string
  name: string
}

export const INVALID_REPO_MESSAGE =
  "That isn't a GitHub repository. Use owner/repo or a URL like https://github.com/owner/repo."

const OWNER = /^[a-z0-9][a-z0-9-]{0,38}$/i
const NAME = /^[\w.-]{1,100}$/

/**
 * Read "owner/repo" or a GitHub URL. This accepts more than the backend does, such as a link to a
 * folder inside a repo, because only the owner and name are sent on.
 */
export function parseRepo(text: string): RepoRef | null {
  const address = text.trim()
  const path = address.replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
  const isUrl = path !== address
  const parts = path.split(/[?#]/)[0].replace(/\/$/, '').split('/')
  if (parts.length < 2 || (!isUrl && parts.length > 2)) return null

  const owner = parts[0]
  const name = parts[1].replace(/\.git$/, '')
  if (!OWNER.test(owner) || !NAME.test(name) || /^\.{1,2}$/.test(name)) return null
  return { owner, name }
}

export const cityPath = ({ owner, name }: RepoRef) => `/city/${owner}/${name}`
