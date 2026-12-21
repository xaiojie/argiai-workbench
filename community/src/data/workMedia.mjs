/**
 * Resolve the single active viewing entry for a work.
 * The work remains one object whether it is watched inside Argi or on an external platform.
 */
export function resolveWorkMedia(media = {}) {
  if (media.deliveryMode === "native-video" && media.mediaUrl) {
    return {
      kind: "native-video",
      available: true,
      primaryLabel: "站内观看",
      target: media.mediaUrl,
      message: "",
    };
  }

  if (media.deliveryMode === "external-link" && media.externalUrl) {
    const platform = media.externalPlatform?.trim() || "发布平台";
    return {
      kind: "external-link",
      available: true,
      primaryLabel: `前往${platform}观看`,
      target: media.externalUrl,
      message: "",
    };
  }

  return {
    kind: "unavailable",
    available: false,
    primaryLabel: "观看入口暂未开放",
    target: null,
    message: "作品暂时无法播放。可先查看作品介绍、作者与制作资料。",
  };
}
