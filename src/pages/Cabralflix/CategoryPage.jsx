import RowsPage from '../../fork/RowsPage.jsx'
import { categoryNavView } from '../../fork/cabralflix.js'
import { categoryPlan } from '../../fork/rowsModel.js'
import { isoDay } from '../../fork/posterOverlay.js'

// Cabralflix: the Series (mediatype tv) or Movies (movie) page of rows, spec §3. Route /cf/category/:mediatype.
export default function CategoryPage(props) {
  const mt = props.mediatype === 'tv' ? 'tv' : 'movie'
  return <RowsPage page={props.page} navView={categoryNavView(mt)} plan={() => categoryPlan(mt, isoDay(new Date()))} />
}
