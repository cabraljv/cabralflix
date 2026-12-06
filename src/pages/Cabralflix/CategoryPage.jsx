import PagePlaceholder from './PagePlaceholder.jsx'
import { categoryNavView } from '../../fork/cabralflix.js'

// Cabralflix: the Series (mediatype tv) or Movies (movie) page of rows, spec §3. Route /cf/category/:mediatype.
export default function CategoryPage(props) {
  return (
    <PagePlaceholder page={props.page} navView={categoryNavView(props.mediatype)} title={props.mediatype === 'tv' ? 'Series' : 'Movies'} />
  )
}
