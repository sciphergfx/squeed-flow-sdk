const options = { backgroundColor: "#ffffff", pixelRatio: 2 };

/** Snapshot a preview page to a data URL (fonts settled first). */
export async function captureImage(
  element: HTMLElement,
  kind: "png" | "jpg" = "png",
): Promise<string> {
  const { toJpeg, toPng } = await import("html-to-image");
  await document.fonts.ready;
  return kind === "png"
    ? toPng(element, options)
    : toJpeg(element, { ...options, quality: 0.95 });
}

export async function downloadImage(
  elements: HTMLElement[],
  kind: "png" | "jpg",
  filename = "content",
): Promise<void> {
  for (const [index, element] of elements.entries()) {
    const link = document.createElement("a");
    link.href = await captureImage(element, kind);
    link.download =
      elements.length === 1 ? `${filename}.${kind}` : `${filename}-${index + 1}.${kind}`;
    link.click();
  }
}
