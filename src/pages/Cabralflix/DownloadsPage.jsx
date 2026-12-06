import PagePlaceholder from './PagePlaceholder.jsx'
import { NAV_VIEW } from '../../fork/cabralflix.js'

// Cabralflix: the server's disk and deleting titles, spec §11. Route /cf/downloads.
export default function DownloadsPage(props) {
  return <PagePlaceholder page={props.page} navView={NAV_VIEW.downloads} title="Downloads" />
}
