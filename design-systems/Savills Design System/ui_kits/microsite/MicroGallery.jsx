/* MicroGallery.jsx — an editorial photo grid with a serif section intro. */
function MicroGallery({ heading, intro, photos }) {
  return (
    <section id="gallery" style={s.section}>
      <div style={s.head}>
        <div style={s.eyebrow}>The Building</div>
        <h2 style={s.h2}>{heading}</h2>
        <p style={s.intro}>{intro}</p>
      </div>
      <div style={s.grid}>
        {photos.map((p, i) => (
          <div key={i} style={{ ...s.tile, gridColumn: i === 0 ? 'span 2' : 'span 1', backgroundImage:`url(${p})` }} />
        ))}
      </div>
    </section>
  );
}
const s = {
  section: { background:'#EEE8E3', padding:'64px 40px' },
  head:    { maxWidth:1120, margin:'0 auto 28px' },
  eyebrow: { fontFamily:"'Gotham','Montserrat',sans-serif", fontSize:12, fontWeight:500, letterSpacing:'.16em', textTransform:'uppercase', color:'#6A769F' },
  h2:      { fontFamily:"'Gotham','Montserrat',sans-serif", fontSize:34, fontWeight:700, letterSpacing:'-.015em', margin:'6px 0 10px', color:'#25273A' },
  intro:   { fontFamily:"'FreightText Pro','Domine',Georgia,serif", fontSize:18, lineHeight:1.5, color:'#25273A', maxWidth:'60ch', margin:0 },
  grid:    { display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gridAutoRows:'220px', gap:14, maxWidth:1120, margin:'0 auto' },
  tile:    { backgroundSize:'cover', backgroundPosition:'center' },
};
window.MicroGallery = MicroGallery;
