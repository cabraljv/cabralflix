import RowsPage from '../../fork/RowsPage.jsx'
import { NAV_VIEW } from '../../fork/cabralflix.js'

// Cabralflix: the Genres page, the catalog of fork/genreCatalog.js as tiles, spec §7.1. Route /cf/genres. Each tile
// opens the genre's page of rows (GenrePage.jsx).
const plan = () => [{ key: 'cf-genres', title: '', kind: 'genreCatalog', filter: 'none' }]

export default function GenresPage(props) {
  return <RowsPage page={props.page} navView={NAV_VIEW.genres} title="Genres" plan={plan} />
}
