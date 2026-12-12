import Dialog from './Dialog.jsx'

// The trailer with sound, in a player of its own.
export default function TrailerDialog(props) {
  return (
    <Dialog wide onClose={props.onClose}>
      <div class="trailer-frame">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${props.videoKey}?autoplay=1&rel=0&modestbranding=1`}
          allow="autoplay; encrypted-media; fullscreen"
          allowfullscreen
          title="Trailer"
        />
      </div>
    </Dialog>
  )
}
