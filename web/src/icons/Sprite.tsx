// 滴答清单官方图标 sprite（页面级隐藏容器，一次渲染，全局 <use> 引用）
// ticktick-icons.json 每项为 { viewBox, body }，viewBox 随图标原始尺寸（如 16/28/48），
// 不能统一写死 24x24，否则非 24 尺寸的图标会被拉伸变形。
import raw from "../ticktick-icons.json";

interface IconDef {
  viewBox: string;
  body: string;
}

const SYMBOLS = raw as unknown as Record<string, IconDef>;

export function IconSprite() {
  return (
    <svg style={{ display: "none" }} aria-hidden="true">
      {Object.entries(SYMBOLS).map(([name, def]) => (
        <symbol
          key={name}
          id={`i-${name}`}
          viewBox={def.viewBox}
          dangerouslySetInnerHTML={{ __html: def.body }}
        />
      ))}
    </svg>
  );
}
