import RowsPage from '../../fork/RowsPage.jsx'
import { networkNavView } from '../../fork/cabralflix.js'
import { networkPlan } from '../../fork/rowsModel.js'
import { createContext, networkProvider } from '../../fork/rowsSource.js'
import { isoDay } from '../../fork/posterOverlay.js'

// Cabralflix: a network's page of rows (Netflix, Prime Video or any other), spec §4. Route /cf/network/:id, with the
// network's name as data { name }. The rows follow the network's streaming catalog when TMDB has a watch provider for
// it in the region, and the network's own titles otherwise.
export default function NetworkPage(props) {
  const id = Number(props.id)
  const name = props.name || `Network ${props.id}`
  const plan = async () => {
    const { provider, region } = await networkProvider(name, createContext())
    return networkPlan({ id, name, provider, region, today: isoDay(new Date()) })
  }
  return <RowsPage page={props.page} navView={networkNavView(id)} title={name} plan={plan} />
}
