/* MicroNav.jsx — slim sticky top bar: logo square, section links, yellow CTA. */
function MicroNav({ links, cta }) {
  return (
    <nav style={s.nav}>
      <img src="../../assets/savills-logo.svg" style={s.logo} alt="Savills" />
      <div style={s.links}>
        {links.map((l, i) => <a key={i} href={'#' + l.toLowerCase()} style={s.link}>{l}</a>)}
      </div>
      <a href="#contact" style={s.cta}>{cta}</a>
    </nav>
  );
}
const s = {
  nav:   { position:'sticky', top:0, zIndex:20, display:'flex', alignItems:'center', gap:24, padding:'14px 32px', background:'#fff', borderBottom:'1px solid #E6E8EC', fontFamily:"'Gotham','Montserrat',sans-serif" },
  logo:  { width:40, height:40 },
  links: { display:'flex', gap:26, marginLeft:'auto' },
  link:  { fontSize:12, fontWeight:500, letterSpacing:'.12em', textTransform:'uppercase', color:'#25273A', textDecoration:'none' },
  cta:   { fontSize:12, fontWeight:700, letterSpacing:'.12em', textTransform:'uppercase', color:'#25273A', background:'#FFDF00', padding:'11px 18px', textDecoration:'none' },
};
window.MicroNav = MicroNav;
