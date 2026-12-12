import { For, Show, createResource, createSignal } from 'solid-js'
import Dialog from '../components/Dialog.jsx'
import Icon from '../components/Icon.jsx'
import { toast } from '../components/Toast.jsx'
import { deleteFromServer, getServerStorage } from '@shared/fork/cabralflixApi.js'
import { L, brDates, brNum } from '../lib/i18n.js'
import { deleteDialog, deleteWhat, deletedToast, diskModel, itemSubtitle, itemTitle, seasonLabel, sizeText, sortItems } from '@shared/fork/downloadsModel.js'

const SORTS = [
  { id: 'size', label: 'Maiores' },
  { id: 'added', label: 'Mais recentes' },
  { id: 'title', label: 'A a Z' },
]

// What's on the server's disk, and deleting titles to free space.
export default function Downloads() {
  const [data, { refetch }] = createResource(getServerStorage)
  const [sort, setSort] = createSignal('size')
  const [filter, setFilter] = createSignal('')
  const [open, setOpen] = createSignal({})
  const [confirm, setConfirm] = createSignal(null)
  const [busy, setBusy] = createSignal(false)
  const disk = () => data() && diskModel(data().disk, data().items, '#e50914', L)
  const items = () => (data() ? sortItems(data().items.slice(), sort(), filter()) : [])

  const doDelete = async () => {
    const { it, season } = confirm()
    setBusy(true)
    try {
      const done = await deleteFromServer({ kind: it.kind, id: it.id, season })
      toast(brNum(deletedToast(deleteWhat(it, season, L), done.freed, L)))
      setConfirm(null)
      refetch()
    } catch (e) {
      toast(`Não deu para apagar: ${e.message}`)
    }
    setBusy(false)
  }

  return (
    <main class="page-top">
      <h1 class="page-title">Downloads</h1>
      <Show when={data()} fallback={<Show when={data.error} fallback={<div class="spinner" />}><p class="empty">Não foi possível ler o disco do servidor.</p></Show>}>
        <section class="disk">
          <div class="disk-top">
            <strong>{brNum(disk().free)}</strong> <span>{brNum(disk().of)}</span>
          </div>
          <div class="disk-bar">
            <i style={{ width: `${disk().usedFrac * 100}%`, background: 'rgba(255,255,255,.35)' }} />
            <i style={{ width: `${disk().libFrac * 100}%`, background: disk().color }} />
          </div>
          <div class="disk-legend">
            <For each={disk().legend}>{(l) => <span>{brNum(l.text)}</span>}</For>
          </div>
        </section>
        <div class="filters">
          <For each={SORTS}>
            {(s) => (
              <button classList={{ on: sort() === s.id }} onClick={() => setSort(s.id)}>
                {s.label}
              </button>
            )}
          </For>
          <input class="field" style={{ height: '34px', width: '240px', margin: 0, 'font-size': '14px' }} placeholder="Filtrar" value={filter()} onInput={(e) => setFilter(e.currentTarget.value)} />
        </div>
        <div class="dl-list">
          <For each={items()}>
            {(it) => {
              const key = `${it.kind}-${it.id}`
              const size = sizeText(it.size, it.total, L)
              return (
                <div class="dl-item">
                  <div class="dl-row">
                    <Show when={it.kind === 'series'} fallback={<span style={{ width: '28px' }} />}>
                      <button class="dl-toggle" aria-label="Temporadas" onClick={() => setOpen({ ...open(), [key]: !open()[key] })}>
                        <Icon name={open()[key] ? 'down' : 'right'} />
                      </button>
                    </Show>
                    <div class="dl-name">
                      <strong>{itemTitle(it)}</strong>
                      <small>{brDates(itemSubtitle(it, L))}</small>
                    </div>
                    <span class="dl-size" classList={{ dim: size.cloud }}>
                      {brNum(size.text)}
                    </span>
                    <Show when={data().canDelete}>
                      <button class="icon-btn" aria-label="Apagar" title="Apagar" onClick={() => setConfirm({ it, season: null })}>
                        <Icon name="trash" />
                      </button>
                    </Show>
                  </div>
                  <Show when={open()[key]}>
                    <For each={it.seasons}>
                      {(s) => (
                        <div class="dl-row season">
                          <span style={{ width: '28px' }} />
                          <div class="dl-name">
                            <span>{seasonLabel(s, L)}</span>
                          </div>
                          <span class="dl-size">{brNum(sizeText(s.size, s.total, L).text)}</span>
                          <Show when={data().canDelete}>
                            <button class="icon-btn" aria-label="Apagar temporada" onClick={() => setConfirm({ it, season: s.season })}>
                              <Icon name="trash" />
                            </button>
                          </Show>
                        </div>
                      )}
                    </For>
                  </Show>
                </div>
              )
            }}
          </For>
        </div>
      </Show>
      <Show when={confirm()}>
        <Dialog title={deleteDialog(confirm().it, confirm().season, L).title} onClose={() => !busy() && setConfirm(null)}>
          <p>{deleteDialog(confirm().it, confirm().season, L).message}</p>
          <div class="actions">
            <button class="btn btn-gray" onClick={() => setConfirm(null)} disabled={busy()}>
              Cancelar
            </button>
            <button class="btn btn-red" onClick={doDelete} disabled={busy()}>
              {busy() ? 'Apagando…' : 'Apagar'}
            </button>
          </div>
        </Dialog>
      </Show>
      <div style={{ height: '60px' }} />
    </main>
  )
}
