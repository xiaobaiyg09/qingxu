// 页面清单（画布式 Hub 唯一配置入口）
// 仅被 index.html 引用；业务页禁止引用本文件。
// 字段：
//   group    分组名（画布分组标签 + 目录分组）
//   title    页面名（卡片头 + 目录项）
//   desc     一句话说明（卡片头副文本）
//   href     业务页相对路径（iframe 加载用）
//   platform 'mobile' | 'pc'（缺省 mobile）
//            卡片均按真实尺寸平铺：mobile 固定 390×852；
//            pc 可用 width/height 声明真实尺寸（缺省 1200×800）
window.XT_PROTO_PAGES = [
  { group: '项目即空间', title: '项目目录', desc: '侧栏创建与单选主题', href: 'projects.html', platform: 'pc', width: 1200, height: 850 },
  { group: '项目即空间', title: '项目详情', desc: '项目主题联动和现有任务视图', href: 'project-detail.html?id=11', platform: 'pc', width: 1200, height: 850 }
];

window.XT_PROTO = {
  /* 保留 query，才能区分同文件不同 demo（如 ?demo=1 / ?demo=many） */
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
    /* 页内跳转常丢掉 query：按文件名回落 */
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
