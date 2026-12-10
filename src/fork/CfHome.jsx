import RowsPage from './RowsPage.jsx'
import { NAV_VIEW } from './cabralflix.js'
import { homePlan } from './rowsModel.js'

// Cabralflix: Home is Seerr's catalog and the library in rows (spec §2, RowsPage with homePlan()).
export default function CfHome(props) {
  return <RowsPage page={props.page} navView={NAV_VIEW.home} plan={homePlan} />
}
