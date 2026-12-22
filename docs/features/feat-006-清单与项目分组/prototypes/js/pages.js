// 页面清单（画布式 Hub 唯一配置入口）
// 仅被 index.html 引用；业务页禁止引用本文件。
window.XT_PROTO_PAGES = [
  { group: '清单与项目分组', title: '项目目录·行式列表', desc: '行式列表+分组分区+侧栏清单区', href: 'projects.html', platform: 'pc', width: 1200, height: 850 },
  { group: '清单与项目分组', title: '清单页', desc: '快速添加默认归属+归属下拉分区', href: 'list.html?id=21', platform: 'pc', width: 1200, height: 850 }
];

window.XT_PROTO = {
  normalizeHref(href) {
    let s = String(href || '').split('/').pop() || '';
    const hash = s.indexOf('#');
    if (hash >= 0) s = s.slice(0, hash);
    try { s = decodeURIComponent(s); } catch (e) {}
    return s || 'index.html';
  },
  fileOnly(href) {
    return this.normalizeHref(href).split('?')[0];
  },
  findPage(href) {
    const norm = this.normalizeHref(href);
    let hit = window.XT_PROTO_PAGES.find(p => this.normalizeHref(p.href) === norm);
    if (hit) return hit;
    const file = norm.split('?')[0];
    return window.XT_PROTO_PAGES.find(p => this.fileOnly(p.href) === file) || null;
  },
  findIndex(href) {
    const norm = this.normalizeHref(href);
    let idx = window.XT_PROTO_PAGES.findIndex(p => this.normalizeHref(p.href) === norm);
    if (idx >= 0) return idx;
    idx = window.XT_PROTO_PAGES.findIndex(p => p.href === href);
    if (idx >= 0) return idx;
    const file = norm.split('?')[0];
    return window.XT_PROTO_PAGES.findIndex(p => this.fileOnly(p.href) === file);
  }
};
