// 滴答清单官方图标 sprite（页面级隐藏容器，一次渲染，全局 <use> 引用）
import raw from "../ticktick-icons.json";

const SYMBOLS = raw as Record<string, string>;

export function IconSprite() {
  return (
    <svg style={{ display: "none" }} aria-hidden="true">
      {Object.entries(SYMBOLS).map(([name, body]) => (
        <symbol key={name} id={`i-${name}`} viewBox="0 0 24 24" dangerouslySetInnerHTML={{ __html: body }} />
      ))}
    </svg>
  );
}
