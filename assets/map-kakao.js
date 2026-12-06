/* 카카오맵 어댑터: 네이버 버전과 같은 앱 코드를 쓰고, 주변 식료품점은 카카오 장소 검색으로 찾음 */
window.MAPKIT = {
  name: 'kakao',
  label: '카카오맵',
  hasPlaceSearch: true,
  load(cb) {
    if (!(window.kakao && kakao.maps && kakao.maps.load)) { cb(false); return; }
    kakao.maps.load(() => cb(true));
  },
  level(zoom) { return Math.max(1, Math.min(14, 20 - zoom)); },
  create(el, c, zoom) {
    this.m = new kakao.maps.Map(el, {center: new kakao.maps.LatLng(c.lat, c.lng), level: this.level(zoom)});
  },
  view(c, zoom) { this.m.setLevel(this.level(zoom)); this.m.panTo(new kakao.maps.LatLng(c.lat, c.lng)); },
  fit(pts, pad) {
    const b = new kakao.maps.LatLngBounds();
    pts.forEach(p => b.extend(new kakao.maps.LatLng(p.lat, p.lng)));
    this.m.setBounds(b, pad.top, pad.right, pad.bottom, pad.left);
  },
  addMarker(p, html, z, onClick) {
    const el = document.createElement('div');
    el.style.cssText = 'position:relative;width:0;height:0';
    el.innerHTML = html;
    if (onClick) el.addEventListener('click', ev => { ev.stopPropagation(); onClick(); });
    const o = new kakao.maps.CustomOverlay({position: new kakao.maps.LatLng(p.lat, p.lng), content: el, xAnchor: 0, yAnchor: 0, zIndex: z, clickable: true});
    o.setMap(this.m);
    return {remove: () => o.setMap(null), setPos: (lat, lng) => o.setPosition(new kakao.maps.LatLng(lat, lng))};
  },
  resize() { if (this.m) this.m.relayout(); },
  onIdle(cb) { kakao.maps.event.addListener(this.m, 'idle', cb); },
  center() { const c = this.m.getCenter(); return {lat: c.getLat(), lng: c.getLng()}; },
  /* 중심에서 반경 안의 식료품점: 편의점·대형마트 분류 + 슈퍼·식자재·청과·정육·수산 키워드 */
  searchStores(c, radius, done) {
    const ps = new kakao.maps.services.Places();
    const loc = new kakao.maps.LatLng(c.lat, c.lng);
    const jobs = [['cat', 'CS2'], ['cat', 'MT1'], ['kw', '슈퍼마켓'], ['kw', '식자재마트'], ['kw', '하나로마트'], ['kw', '청과'], ['kw', '정육점'], ['kw', '수산']];
    const found = {};
    let pending = jobs.length;
    const OK = kakao.maps.services.Status.OK;
    jobs.forEach(([kind, v]) => {
      const cb = (data, status, pg) => {
        if (status === OK) {
          data.forEach(d => { found[d.id] = d; });
          if (pg && pg.hasNextPage && pg.current < 3) { pg.nextPage(); return; }
        }
        if (--pending === 0) done(Object.values(found));
      };
      const opt = {location: loc, radius: Math.min(20000, Math.max(300, Math.round(radius))), sort: kakao.maps.services.SortBy.DISTANCE};
      if (kind === 'cat') ps.categorySearch(v, cb, opt); else ps.keywordSearch(v, cb, opt);
    });
  }
};
