// Cabralflix: a title that has just landed can open before Jellyfin has read its metadata. The status API reports it
// ready as soon as the file is in the library, so the page shows the folder's name ("Toy Story (1995)
// [tmdbid-862]") with no picture or overview. The page reads the item again until the metadata is in. No drawing
// here, so checks run in node.

export const METADATA_RETRY_MS = 5000
export const METADATA_TRIES = 12

const FOLDER_ID = /\[(tmdbid|imdbid|tvdbid)[-=][^\]]+\]/i

// Whether a library movie or series still waits on its metadata: its name is still the folder's name, or it has
// neither an overview nor a poster yet.
export const awaitsMetadata = (item) => {
  if (!item || (item.Type !== 'Movie' && item.Type !== 'Series')) return false
  if (FOLDER_ID.test(item.Name || '')) return true
  return !item.Overview && !(item.ImageTags && item.ImageTags.Primary)
}
