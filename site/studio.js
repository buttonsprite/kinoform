// Use the workbench's import path so the preview is a normal, editable timeline.
;(async () => {
  const look = new URLSearchParams(location.search).get('look')
  if (!['slow-travel', 'clear-tutorial'].includes(look)) return
  const travel = look === 'slow-travel'
  const names = travel ? ['travel', 'chime'] : ['lesson1', 'lesson2']
  const get = async (path) => {
    const response = await fetch('../' + path)
    if (!response.ok) throw Error('HTTP ' + response.status)
    return response
  }
  const style = await (await get('styles/' + look + '.style.json')).json()
  const media = await Promise.all(
    names.map(
      async (name) =>
        new File([await (await get('media/' + name + '.mp4')).blob()], name + '.mp4', {
          type: 'video/mp4',
        }),
    ),
  )
  const project = await window.filmAgent({ op: 'init', style }, media)
  project.name = style.name
  if (travel) {
    const [coast, chime] = project.clips
    project.clips = [
      { ...chime, in: 0, out: 65 },
      coast,
      { ...chime, id: crypto.randomUUID(), in: 160, out: 236 },
    ]
  } else {
    project.clips[0].layers = [
      { asset: 'fx.underline', from: 48, to: 71, x: 0.5, y: 0.635, scale: 0.6 },
    ]
    project.clips[1].layers = [
      { asset: 'fx.underline', from: 118, to: 145, x: 0.5, y: 0.626, scale: 0.6 },
    ]
  }
  await workspace.restore(project, media)
})().catch((error) => {
  console.error(error)
  const warning = document.createElement('p')
  warning.textContent =
    '未能载入样片。请在桌面版 Chrome 中重试。 / Try opening this sample in desktop Chrome.'
  document.body.prepend(warning)
})
