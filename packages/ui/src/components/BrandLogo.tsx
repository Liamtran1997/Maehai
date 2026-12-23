/** The shop's logo image (emblem and name). Its lettering is brand green, so it sits on the light header without a plate. */
export function BrandLogo({ src = "/brand/logo.png", height = 44, alt = "หมูยอแม่ฮาย" }: { src?: string; height?: number; alt?: string }) {
  return <img src={src} alt={alt} width={Math.round((height * 375) / 116)} height={height} style={{ height, width: "auto", display: "block" }} />;
}
