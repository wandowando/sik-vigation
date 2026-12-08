/* 네이버 지도 어댑터: 앱 코드가 지도 종류와 상관없이 같은 방식으로 쓰도록 감싼 것 */
window.MAPKIT = {
  name: 'naver',
  label: '네이버 지도',
  hasPlaceSearch: false,
  load(cb) { cb(!!(window.naver && naver.maps) && !window.__mapAuthFail); },
  create(el, c, zoom) {
    this.m = new naver.maps.Map(el, {
      center: new naver.maps.LatLng(c.lat, c.lng), zoom: zoom, minZoom: 8,
      zoomControl: false, scaleControl: false, mapDataControl: false, mapTypeControl: false,
      logoControlOptions: {position: naver.maps.Position.LEFT_CENTER}
    });
  },
  view(c, zoom) { this.m.morph(new naver.maps.LatLng(c.lat, c.lng), zoom); },
  fit(pts, pad) {
    const b = new naver.maps.LatLngBounds();
    pts.forEach(p => b.extend(new naver.maps.LatLng(p.lat, p.lng)));
    /* 목표 위치를 먼저 계산한 뒤 원래 자리로 돌려 놓고, morph로 부드럽게 이동 */
    try {
      const c0 = this.m.getCenter(), z0 = this.m.getZoom();
      this.m.fitBounds(b, pad);
      const c1 = this.m.getCenter(), z1 = this.m.getZoom();
      this.m.setCenter(c0); this.m.setZoom(z0, false);
      this.m.morph(c1, z1, {duration: 520});
    } catch (e) { this.m.fitBounds(b, pad); }
  },
  addMarker(p, html, z, onClick) {
    const mk = new naver.maps.Marker({position: new naver.maps.LatLng(p.lat, p.lng), map: this.m, zIndex: z,
      icon: {content: '<div style="position:relative;width:0;height:0">' + html + '</div>', anchor: new naver.maps.Point(0, 0)}});
    if (onClick) naver.maps.Event.addListener(mk, 'click', onClick);
    return {remove: () => mk.setMap(null), setPos: (lat, lng) => mk.setPosition(new naver.maps.LatLng(lat, lng))};
  },
  resize(w, h) { if (this.m) this.m.setSize(new naver.maps.Size(w, h)); },
  onIdle(cb) { naver.maps.Event.addListener(this.m, 'idle', cb); },
  center() { const c = this.m.getCenter(); return {lat: c.lat(), lng: c.lng()}; },
  geocode(q, cb) {
    if (!(naver.maps.Service && naver.maps.Service.geocode)) { cb(null); return; }
    naver.maps.Service.geocode({query: q}, (status, res) => {
      if (status !== naver.maps.Service.Status.OK) { cb(null); return; }
      const a = res && res.v2 && res.v2.addresses && res.v2.addresses[0];
      cb(a ? {lat: +a.y, lng: +a.x} : null);
    });
  }
};
