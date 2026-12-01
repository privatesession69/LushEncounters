/** Reads an image file and downsizes it to a small JPEG data URL (keeps LocalStorage small). Rejects for non-images. */
export function readImage(file: File, max = 480): Promise<string> {
  return new Promise((res, rej) => {
    if (!file.type.startsWith('image/')) { rej(new Error('Not an image')); return; }
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      URL.revokeObjectURL(url);
      if (!g) { rej(new Error('Canvas unavailable')); return; }
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Unreadable image')); };
    img.src = url;
  });
}
