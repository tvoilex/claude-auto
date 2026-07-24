/* MicroHero.jsx — full-bleed photo hero with a navy scrim, eyebrow, big name
   and a serif standfirst. The yellow bar is the brand's pointing gesture. */
function MicroHero({ photo, eyebrow, name, address, standfirst }) {
  return (
    <header style={s.hero}>
      <img src={photo} style={s.photo} alt="" />
      <div style={s.scrim} />
      <div style={s.inner}>
        <div style={s.eyebrow}>{eyebrow}</div>
        <div style={s.bar} />
        <h1 style={s.name}>{name}</h1>
        <div style={s.addr}>{address}</div>
        <p style={s.standfirst}>{standfirst}</p>
      </div>
    </header>
  );
}
const s = {
  hero:      { position:'relative', minHeight:520, display:'flex', alignItems:'flex-end', color:'#fff', fontFamily:"'Gotham','Montserrat',sans-serif", overflow:'hidden' },
  photo:     { position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover' },
  scrim:     { position:'absolute', inset:0, background:'linear-gradient(180deg, rgba(37,39,58,.15) 0%, rgba(37,39,58,.85) 100%)' },
  inner:     { position:'relative', zIndex:2, padding:'0 40px 56px', maxWidth:820 },
  eyebrow:   { fontSize:13, fontWeight:500, letterSpacing:'.2em', textTransform:'uppercase', color:'#FFDF00' },
  bar:       { width:64, height:5, background:'#FFDF00', margin:'14px 0 18px' },
  name:      { fontSize:68, fontWeight:700, lineHeight:1, letterSpacing:'-.02em', margin:0 },
  addr:      { fontSize:15, letterSpacing:'.16em', textTransform:'uppercase', opacity:.85, marginTop:14 },
  standfirst:{ fontFamily:"'FreightText Pro','Domine',Georgia,serif", fontSize:20, lineHeight:1.5, marginTop:18, maxWidth:'52ch', color:'rgba(255,255,255,.92)' },
};
window.MicroHero = MicroHero;
