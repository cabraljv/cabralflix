import PagePlaceholder from './PagePlaceholder.jsx'
import { NAV_VIEW } from '../../fork/cabralflix.js'

// Cabralflix: the Genres page, the catalog of fork/genreCatalog.js as cards, spec §7.1. Route /cf/genres.
export default function GenresPage(props) {
  return <PagePlaceholder page={props.page} navView={NAV_VIEW.genres} title="Genres" />
}
