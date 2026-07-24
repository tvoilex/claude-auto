/* MicroGallery.jsx — Editorial photo mosaic: one tall lead image plus a
   stacked column, then a full-width strip. No borders — the image is the edge. */
function MicroGallery({ images }) {
  return (
    <section id="gallery" style={galStyles.wrap}>
      <div style={galStyles.marker}><span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; GALLERY</div>
      <div style={galStyles.mosaic}>
        <div style={{ ...galStyles.tile, ...galStyles.lead, backgroundImage: `url(${images[0]})` }} />
        <div style={{ ...galStyles.tile, backgroundImage: `url(${images[1]})` }} />
        <div style={{ ...galStyles.tile, backgroundImage: `url(${images[2]})` }} />
      </div>
      <div style={galStyles.strip}>
        <div style={{ ...galStyles.tile, backgroundImage: `url(${images[3]})` }} />
        <div style={{ ...galStyles.tile, backgroundImage: `url(${images[4]})` }} />
      </div>
    </section>
  );
}
const galStyles = {
  wrap: { padding: '0 5% 80px', maxWidth: 1280, margin: '0 auto', fontFamily: "'Jost',sans-serif", color: '#00011F' },
  marker: { fontSize: 12, letterSpacing: '.22em', textTransform: 'uppercase', color: '#818A8F', marginBottom: 24 },
  mosaic: { display: 'grid', gridTemplateColumns: '2fr 1fr', gridTemplateRows: '1fr 1fr', gap: 12, height: 520, marginBottom: 12 },
  lead: { gridRow: '1 / span 2' },
  strip: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, height: 300 },
  tile: { backgroundSize: 'cover', backgroundPosition: 'center', background: '#3a5a78' },
};
window.MicroGallery = MicroGallery;
