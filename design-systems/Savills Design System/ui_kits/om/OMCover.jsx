/* OMCover.jsx — cover of a Savills investment / offering document.
   Full-bleed photo, navy gradient scrim, a yellow pointing bar, the property
   name in Gotham Bold and the logo square lower-right. */
function OMCover({ photo, kicker, propertyName, address, prepared }) {
  return (
    <div style={s.page}>
      <img src={photo} style={s.photo} alt="" />
      <div style={s.scrim} />
      <div style={s.topbar}>
        <span style={s.brandline}>Savills&nbsp;·&nbsp;Capital Markets</span>
        <span style={s.conf}>Strictly Private &amp; Confidential</span>
      </div>
      <div style={s.content}>
        <div style={s.kicker}>{kicker}</div>
        <div style={s.bar} />
        <h1 style={s.name}>{propertyName}</h1>
        <div style={s.address}>{address}</div>
      </div>
      <div style={s.prepared}>{prepared}</div>
      <img src="../../assets/savills-logo.svg" style={s.logo} alt="Savills" />
    </div>
  );
}
const s = {
  page:     { position:'relative', width:'100%', aspectRatio:'11/8.5', background:'#25273A', overflow:'hidden', color:'#fff', fontFamily:"'Gotham','Montserrat',sans-serif" },
  photo:    { position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover' },
  scrim:    { position:'absolute', inset:0, background:'linear-gradient(120deg, rgba(37,39,58,.82) 0%, rgba(37,39,58,.35) 55%, rgba(37,39,58,.15) 100%)' },
  topbar:   { position:'absolute', top:28, left:36, right:36, display:'flex', justifyContent:'space-between', zIndex:3, fontSize:11, letterSpacing:'.18em', textTransform:'uppercase' },
  brandline:{ fontWeight:500 },
  conf:     { color:'rgba(255,255,255,.75)' },
  content:  { position:'absolute', left:36, right:36, bottom:'20%', zIndex:3 },
  kicker:   { fontSize:13, fontWeight:500, letterSpacing:'.22em', textTransform:'uppercase', color:'#FFDF00' },
  bar:      { width:64, height:5, background:'#FFDF00', margin:'14px 0 18px' },
  name:     { fontSize:62, fontWeight:700, lineHeight:1, letterSpacing:'-.02em', margin:0 },
  address:  { fontSize:15, letterSpacing:'.16em', textTransform:'uppercase', opacity:.85, marginTop:14 },
  prepared: { position:'absolute', left:36, bottom:30, zIndex:3, fontSize:11, letterSpacing:'.14em', textTransform:'uppercase', color:'rgba(255,255,255,.75)' },
  logo:     { position:'absolute', right:36, bottom:28, width:60, height:60, zIndex:3 },
};
window.OMCover = OMCover;
