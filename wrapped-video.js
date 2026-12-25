const WIDTH = 1280;
const HEIGHT = 720;
const FRAME_RATE = 24;
const MAX_DURATION_SECONDS = 30;
const MAX_FRAMES = FRAME_RATE * MAX_DURATION_SECONDS;
const TRANSITION_DURATION = 0.22;
const BITRATE = 2_500_000;

const colors = {
  paper: "#f6f1e7",
  ink: "#273d31",
  green: "#315c43",
  muted: "#7d8279",
  gold: "#bd9953",
  red: "#9d423b",
};

function wrapText(context, text, maxWidth) {
  const lines = [];
  const paragraphs = String(text || "").split(/\r?\n/);

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }

    let line = "";
    for (const word of words) {
      if (context.measureText(word).width > maxWidth) {
        if (line) lines.push(line);
        line = "";
        for (const character of Array.from(word)) {
          if (context.measureText(line + character).width > maxWidth && line) {
            lines.push(line);
            line = character;
          } else {
            line += character;
          }
        }
      } else if (!line || context.measureText(`${line} ${word}`).width <= maxWidth) {
        line = line ? `${line} ${word}` : word;
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }

  return lines.length ? lines : [""];
}

function createSlides(groups, teacherName, measureContext) {
  const slides = [{
    type: "cover",
    duration: 1.25,
    teacherName,
    senderCount: groups.length,
    wishCount: groups.reduce((count, group) => count + group.wishes.length, 0),
  }];

  for (const group of groups) {
    group.wishes.forEach((wish, wishIndex) => {
      measureContext.font = '500 28px "Playfair Display", Georgia, serif';
      const lines = wrapText(measureContext, wish.message, wish.photo_url ? 700 : 1040);
      const linesPerPage = wish.photo_url ? 8 : 10;
      const pageCount = Math.ceil(lines.length / linesPerPage);

      for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
        const pageLines = lines.slice(pageIndex * linesPerPage, (pageIndex + 1) * linesPerPage);
        slides.push({
          type: "wish",
          duration: Math.min(1.4, Math.max(0.7, 0.45 + pageLines.length * 0.045)),
          sender: group.sender,
          wishNumber: wishIndex + 1,
          wishCount: group.wishes.length,
          pageNumber: pageIndex + 1,
          pageCount,
          lines: pageLines,
          photoUrl: pageIndex === 0 ? wish.photo_url : "",
        });
      }
    });
  }

  slides.push({
    type: "closing",
    duration: 1.3,
    senderCount: groups.length,
    wishCount: groups.reduce((count, group) => count + group.wishes.length, 0),
    teacherName,
  });
  return slides;
}

function allocateSlideFrames(slides) {
  if (slides.length > MAX_FRAMES) {
    throw new Error("Có quá nhiều trang lời chúc để đưa vào video tối đa 30 giây.");
  }

  const desiredFrames = slides.map((slide) => slide.duration * FRAME_RATE);
  const desiredTotal = desiredFrames.reduce((total, frames) => total + frames, 0);
  const totalFrames = Math.min(MAX_FRAMES, Math.max(slides.length, Math.ceil(desiredTotal)));
  const additionalFrames = totalFrames - slides.length;
  const weights = desiredFrames.map((frames) => Math.max(0, frames - 1));
  const totalWeight = weights.reduce((total, weight) => total + weight, 0);
  const allocations = weights.map((weight) => {
    const exactFrames = totalWeight ? (additionalFrames * weight) / totalWeight : 0;
    return { frames: Math.floor(exactFrames), remainder: exactFrames % 1 };
  });
  const unallocated = additionalFrames - allocations.reduce((total, item) => total + item.frames, 0);
  const priority = allocations
    .map((item, index) => ({ index, remainder: item.remainder }))
    .sort((a, b) => b.remainder - a.remainder);
  for (let index = 0; index < unallocated; index++) {
    allocations[priority[index].index].frames++;
  }

  slides.forEach((slide, index) => {
    slide.frameCount = allocations[index].frames + 1;
    slide.duration = slide.frameCount / FRAME_RATE;
  });
  return totalFrames;
}

function drawBackground(context) {
  const gradient = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
  gradient.addColorStop(0, "#fcf8ed");
  gradient.addColorStop(0.55, "#f3eddf");
  gradient.addColorStop(1, "#eee5d4");
  context.fillStyle = gradient;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  context.globalAlpha = 0.45;
  context.fillStyle = "#d9c99f";
  for (let index = 0; index < 28; index++) {
    const x = (index * 197 + 71) % WIDTH;
    const y = (index * 311 + 89) % HEIGHT;
    const radius = index % 3 === 0 ? 3 : 1.5;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;

  context.fillStyle = "#fffdf7";
  context.shadowColor = "rgba(63, 48, 26, .12)";
  context.shadowBlur = 30;
  context.shadowOffsetY = 12;
  context.beginPath();
  context.roundRect(30, 30, WIDTH - 60, HEIGHT - 60, 28);
  context.fill();
  context.shadowColor = "transparent";
  context.shadowBlur = 0;
  context.shadowOffsetY = 0;
}

function drawEyebrow(context, text, y) {
  context.fillStyle = colors.gold;
  context.font = '700 15px "DM Sans", Arial, sans-serif';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.letterSpacing = "2px";
  context.fillText(text, WIDTH / 2, y);
  context.letterSpacing = "0px";
}

function drawCenteredText(context, text, y, font, color, maxWidth = 560) {
  context.fillStyle = color;
  context.font = font;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const lines = wrapText(context, text, maxWidth);
  const lineHeight = parseFloat(font.match(/(\d+(?:\.\d+)?)px/)?.[1] || "36") * 1.3;
  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, index) => context.fillText(line, WIDTH / 2, startY + index * lineHeight, maxWidth));
  return lines.length;
}

function drawWishSlide(context, slide, images) {
  drawEyebrow(context, `MÓN QUÀ ${String(slide.wishNumber).padStart(2, "0")} / ${String(slide.wishCount).padStart(2, "0")}`, 92);
  drawCenteredText(
    context,
    `Từ ${slide.sender}`,
    166,
    '600 34px "Playfair Display", Georgia, serif',
    colors.green,
    1080,
  );
  if (slide.pageCount > 1) {
    context.fillStyle = colors.muted;
    context.font = '500 14px "DM Sans", Arial, sans-serif';
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(`Lời chúc tiếp tục · ${slide.pageNumber}/${slide.pageCount}`, WIDTH / 2, 202);
  }

  context.fillStyle = "#fffaf0";
  context.strokeStyle = "#e8dfce";
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(60, 228, WIDTH - 120, 402, 20);
  context.fill();
  context.stroke();

  if (slide.photoUrl) {
    const image = images.get(slide.photoUrl);
    if (image) {
      const box = { x: 96, y: 275, width: 300, height: 300 };
      const scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      context.drawImage(image, box.x + (box.width - width) / 2, box.y + (box.height - height) / 2, width, height);
    }
  }

  context.fillStyle = colors.ink;
  context.font = '500 28px "Playfair Display", Georgia, serif';
  context.textAlign = "left";
  context.textBaseline = "top";
  const lineHeight = 35;
  const startX = slide.photoUrl ? 452 : 120;
  const startY = 277;
  const maxWidth = slide.photoUrl ? 700 : 1040;
  slide.lines.forEach((line, index) => context.fillText(line, startX, startY + index * lineHeight, maxWidth));

  context.fillStyle = colors.gold;
  context.font = '20px Georgia, serif';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("✦", WIDTH / 2, 602);
}

function drawSlide(context, slide, images) {
  context.clearRect(0, 0, WIDTH, HEIGHT);
  drawBackground(context);
  context.textAlign = "center";

  if (slide.type === "cover") {
    drawEyebrow(context, "MỘT CUỐN LƯU BÚT", 142);
    context.fillStyle = colors.gold;
    context.font = '58px Georgia, serif';
    context.textBaseline = "middle";
    context.fillText("✦", WIDTH / 2, 238);
    drawCenteredText(
      context,
      `Những lời thương dành tặng ${slide.teacherName}`,
      360,
      '600 44px "Playfair Display", Georgia, serif',
      colors.green,
      1040,
    );
    drawCenteredText(
      context,
      `${slide.senderCount} người · ${slide.wishCount} lời chúc`,
      478,
      '500 21px "DM Sans", Arial, sans-serif',
      colors.muted,
    );
    drawCenteredText(
      context,
      "Gom lại bằng tất cả yêu thương",
      548,
      'italic 23px "Playfair Display", Georgia, serif',
      colors.red,
    );
  } else if (slide.type === "wish") {
    drawWishSlide(context, slide, images);
  } else {
    drawEyebrow(context, "GÓP NHẶT TỪNG YÊU THƯƠNG", 216);
    context.fillStyle = colors.gold;
    context.font = '56px Georgia, serif';
    context.textBaseline = "middle";
    context.fillText("✦", WIDTH / 2, 300);
    drawCenteredText(
      context,
      `Chúc mừng sinh nhật ${slide.teacherName}`,
      376,
      '600 43px "Playfair Display", Georgia, serif',
      colors.green,
      1040,
    );
    drawCenteredText(
      context,
      `${slide.senderCount} người đã gửi ${slide.wishCount} lời chúc`,
      480,
      '500 20px "DM Sans", Arial, sans-serif',
      colors.muted,
    );
    drawCenteredText(
      context,
      "Chúng em thương cô thật nhiều!",
      540,
      'italic 24px "Playfair Display", Georgia, serif',
      colors.red,
    );
  }

  context.fillStyle = colors.gold;
  context.font = '500 16px "DM Sans", Arial, sans-serif';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("MÙA QUÀ YÊU THƯƠNG", WIDTH / 2, HEIGHT - 42);
}

async function loadSlideImages(slides) {
  const urls = [...new Set(slides.map((slide) => slide.photoUrl).filter(Boolean))];
  const entries = await Promise.all(urls.map((url) => new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve([url, image]);
    image.onerror = () => reject(new Error("Không tải được ảnh trong lời chúc. Hãy thử tải lại trang rồi xuất video lần nữa."));
    image.src = url;
  })));
  return new Map(entries);
}

function makeDownloadName(teacherName) {
  const safeName = teacherName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return `wrapped-sinh-nhat-${safeName || "co-giao"}.mp4`;
}

function downloadVideo(buffer, teacherName, mimeType) {
  const blob = new Blob([buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = makeDownloadName(teacherName);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function exportWrappedVideo(teacherName, groups, onProgress = () => {}) {
  if (!("VideoEncoder" in window)) {
    throw new Error("Trình duyệt này chưa hỗ trợ tạo video MP4. Hãy thử Chrome, Edge hoặc Safari phiên bản mới.");
  }

  onProgress("Đang chuẩn bị ảnh và nội dung...");
  await document.fonts.ready;

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Không thể khởi tạo khung hình video trên thiết bị này.");

  const slides = createSlides(groups, teacherName, context);
  const totalFrames = allocateSlideFrames(slides);
  const images = await loadSlideImages(slides);
  const { Output, Mp4OutputFormat, BufferTarget, CanvasSource, Quality, getFirstEncodableVideoCodec } =
    await import("https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/+esm");
  const format = new Mp4OutputFormat({ fastStart: "in-memory" });
  const codec = await getFirstEncodableVideoCodec(["avc"], {
    width: WIDTH,
    height: HEIGHT,
  });
  if (!codec) {
    throw new Error("Thiết bị này chưa hỗ trợ mã hóa video MP4 H.264.");
  }

  const target = new BufferTarget();
  const output = new Output({ format, target });
  const videoSource = new CanvasSource(canvas, {
    codec,
    quality: new Quality({ bitrate: BITRATE }),
  });
  output.addVideoTrack(videoSource, { frameRate: FRAME_RATE });
  await output.start();

  const slideCanvases = [document.createElement("canvas"), document.createElement("canvas")];
  slideCanvases.forEach((slideCanvas) => {
    slideCanvas.width = WIDTH;
    slideCanvas.height = HEIGHT;
  });
  const slideContexts = slideCanvases.map((slideCanvas) => slideCanvas.getContext("2d"));
  let activeCanvasIndex = 0;
  let activeSlideIndex = 0;
  drawSlide(slideContexts[activeCanvasIndex], slides[0], images);
  let slideStart = 0;

  try {
    for (let frame = 0; frame < totalFrames; frame++) {
      const timestamp = frame / FRAME_RATE;
      while (
        activeSlideIndex < slides.length - 1
        && timestamp >= slideStart + slides[activeSlideIndex].duration
      ) {
        slideStart += slides[activeSlideIndex].duration;
        activeSlideIndex++;
        const nextCanvasIndex = 1 - activeCanvasIndex;
        drawSlide(slideContexts[nextCanvasIndex], slides[activeSlideIndex], images);
        activeCanvasIndex = nextCanvasIndex;
      }

      const elapsed = timestamp - slideStart;
      const currentSlideDuration = slides[activeSlideIndex].duration;
      const transitionDuration = currentSlideDuration >= 0.5
        ? Math.min(TRANSITION_DURATION, currentSlideDuration * 0.35)
        : 0;
      const transitionProgress = activeSlideIndex > 0 && transitionDuration > 0
        ? Math.min(elapsed / transitionDuration, 1)
        : 1;
      context.clearRect(0, 0, WIDTH, HEIGHT);
      if (transitionProgress < 1) {
        const previousCanvas = slideCanvases[1 - activeCanvasIndex];
        context.drawImage(previousCanvas, -transitionProgress * WIDTH, 0);
        context.globalAlpha = transitionProgress;
        context.drawImage(slideCanvases[activeCanvasIndex], (1 - transitionProgress) * WIDTH, 0);
        context.globalAlpha = 1;
      } else {
        context.drawImage(slideCanvases[activeCanvasIndex], 0, 0);
      }

      await videoSource.add(timestamp, 1 / FRAME_RATE);
      if (frame % FRAME_RATE === 0 || frame === totalFrames - 1) {
        onProgress(`Đang tạo MP4... ${Math.round(((frame + 1) / totalFrames) * 100)}%`);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    videoSource.close();
    onProgress("Đang hoàn tất tệp MP4...");
    await output.finalize();
  } catch (error) {
    if (output.state === "started" || output.state === "finalizing") {
      await output.cancel();
    }
    throw error;
  } finally {
    slideCanvases.forEach((slideCanvas) => slideCanvas.remove());
  }

  if (!target.buffer) throw new Error("Không tạo được tệp MP4 hoàn chỉnh.");
  downloadVideo(target.buffer, teacherName, format.mimeType);
}
