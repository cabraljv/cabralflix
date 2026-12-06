import PagePlaceholder from './PagePlaceholder.jsx'
import { NAV_VIEW } from '../../fork/cabralflix.js'
import { genreByKey } from '../../fork/genreCatalog.js'

// Cabralflix: one genre's page of rows by subgenre, spec §7.3. Route /cf/genre/:key, key as in genreCatalog.js. The nav
// marks Genres.
export default function GenrePage(props) {
  const genre = () => genreByKey(props.key)
  return <PagePlaceholder page={props.page} navView={NAV_VIEW.genres} title={genre() ? genre().name : String(props.key)} />
}
