import PagePlaceholder from './PagePlaceholder.jsx'
import { networkNavView } from '../../fork/cabralflix.js'

// Cabralflix: a network's page of rows (Netflix, Prime Video or any other), spec §4. Route /cf/network/:id, with the
// network's name as data { name }.
export default function NetworkPage(props) {
  return <PagePlaceholder page={props.page} navView={networkNavView(props.id)} title={props.name || `Network ${props.id}`} />
}
