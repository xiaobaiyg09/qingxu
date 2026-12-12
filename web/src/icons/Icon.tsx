// 图标组件：引用全局 sprite（滴答 DOM 同款 use 方式）
export function Icon({
  name,
  className,
  style,
}: {
  name: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <svg className={className} style={style} aria-hidden="true">
      <use xlinkHref={`#i-${name}`} href={`#i-${name}`} />
    </svg>
  );
}
