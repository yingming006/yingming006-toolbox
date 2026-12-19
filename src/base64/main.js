import { bytesToBase64, base64ToBytes, parseBase64Input, detectImageMime } from './core.js';

// ================= 主题切换（localStorage 持久化，与全站约定一致） =================
const BASE64_THEME_KEY = 'yingming006:base64:theme';
const themeBtn = document.getElementById("themeBtn");

// 太阳 SVG (深色模式下显示，提示点击可切换到浅色)
const sunIcon = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`;

// 月亮 SVG (浅色模式下显示，提示点击可切换到深色)
const moonIcon = `<svg viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;

function setBase64Theme(theme, persist) {
  document.documentElement.setAttribute("data-theme", theme);
  if (persist) localStorage.setItem(BASE64_THEME_KEY, theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === "dark" ? "#0f1115" : "#ffffff";
  themeBtn.innerHTML = theme === "dark" ? sunIcon : moonIcon;
  themeBtn.setAttribute("title", theme === "dark" ? "切换至浅色模式" : "切换至深色模式");
}

themeBtn.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme");
  setBase64Theme(current === "dark" ? "light" : "dark", true);
});

window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
  if (!localStorage.getItem(BASE64_THEME_KEY)) {
    setBase64Theme(e.matches ? "dark" : "light", false);
  }
});

// 同步按钮图标（主题已由 head 脚本设置）
setBase64Theme(document.documentElement.getAttribute("data-theme") || "light", false);

const textTabBtn = document.getElementById("textTabBtn");
const imageTabBtn = document.getElementById("imageTabBtn");
const textPanel = document.getElementById("textPanel");
const imagePanel = document.getElementById("imagePanel");

const plainText = document.getElementById("plainText");
const textBase64 = document.getElementById("textBase64");
const plainMeta = document.getElementById("plainMeta");
const textBase64Meta = document.getElementById("textBase64Meta");

const imageFileInput = document.getElementById("imageFileInput");
const uploadZone = document.getElementById("uploadZone");
const imageActions = document.getElementById("imageActions");
const imagePreview = document.getElementById("imagePreview");
const imageUploadMeta = document.getElementById("imageUploadMeta");
const imagePreviewMeta = document.getElementById("imagePreviewMeta");
const previewEmpty = document.getElementById("previewEmpty");
const imageBase64 = document.getElementById("imageBase64");
const imageBase64Meta = document.getElementById("imageBase64Meta");

const lightbox = document.getElementById("lightbox");
const lightboxImage = document.getElementById("lightboxImage");

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
const softDecoder = new TextDecoder("utf-8");

let previewObjectUrl = "";
let previewSource = "";

function updateMeta() {
  plainMeta.textContent = `${plainText.value.length} 字`;
  textBase64Meta.textContent = `${textBase64.value.length} 字`;
  imageBase64Meta.textContent = `${imageBase64.value.length} 字`;
}

function setActiveTab(name) {
  const isText = name === "text";
  textTabBtn.classList.toggle("active", isText);
  imageTabBtn.classList.toggle("active", !isText);
  textPanel.classList.toggle("active", isText);
  imagePanel.classList.toggle("active", !isText);
  textTabBtn.setAttribute("aria-selected", String(isText));
  imageTabBtn.setAttribute("aria-selected", String(!isText));
}


function revokePreviewUrl() {
  if (!previewObjectUrl) {
    return;
  }

  URL.revokeObjectURL(previewObjectUrl);
  previewObjectUrl = "";
}

function updateImageActions() {
  imageActions.classList.toggle("hidden", !imageFileInput.files[0]);
}

function clearPreview() {
  revokePreviewUrl();
  imagePreview.classList.remove("show");
  imagePreview.removeAttribute("src");
  previewEmpty.style.display = "block";
  imageUploadMeta.textContent = imageFileInput.files[0]?.name || "未选择";
  imagePreviewMeta.textContent = "暂无图片";
  previewSource = "";
  hideLightbox();
  updateImageActions();
}

function showPreview(src, info, source) {
  revokePreviewUrl();
  if (src.startsWith("blob:")) {
    previewObjectUrl = src;
  }

  imagePreview.src = src;
  imagePreview.classList.add("show");
  previewEmpty.style.display = "none";
  imagePreviewMeta.textContent = info;
  previewSource = source;
  updateImageActions();
}

function showLightbox() {
  if (!imagePreview.src) {
    return;
  }

  lightboxImage.src = imagePreview.src;
  lightbox.classList.add("show");
  lightbox.setAttribute("aria-hidden", "false");
}

function hideLightbox() {
  lightbox.classList.remove("show");
  lightbox.setAttribute("aria-hidden", "true");
  lightboxImage.removeAttribute("src");
}

function encodeText() {
  if (!plainText.value) {
    textBase64.value = "";
    updateMeta();
    return;
  }

  textBase64.value = bytesToBase64(encoder.encode(plainText.value));
  updateMeta();
}

function decodeText() {
  const bytes = base64ToBytes(textBase64.value);
  if (!bytes) {
    // 明确反馈，而不是静默无操作
    plainText.value = "";
    textBase64Meta.textContent = "解码失败：不是有效的 Base64 文本";
    return;
  }

  try {
    plainText.value = decoder.decode(bytes);
    updateMeta();
  } catch {
    plainText.value = "";
    textBase64Meta.textContent = "解码失败：不是合法的 UTF-8 文本（可能是二进制数据）";
  }
}

function encodeImage() {
  const file = imageFileInput.files[0];
  if (!file) {
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    imageBase64.value = typeof reader.result === "string" ? reader.result : "";
    updateMeta();
  };
  reader.readAsDataURL(file);

  const src = URL.createObjectURL(file);
  showPreview(src, `${file.name} / ${file.type || "image"} / ${file.size} bytes`, "file");
}

function decodeImage() {
  const parsed = parseBase64Input(imageBase64.value);
  if (!parsed) {
    clearPreview();
    updateMeta();
    return;
  }

  const mime = parsed.mime && parsed.mime.startsWith("image/")
    ? parsed.mime
    : detectImageMime(parsed.bytes);

  if (!mime) {
    clearPreview();
    updateMeta();
    return;
  }

  const src = parsed.src || URL.createObjectURL(new Blob([parsed.bytes], { type: mime }));
  showPreview(src, `${mime} / ${parsed.bytes.length} bytes`, "base64");
  updateMeta();
}

async function copyText(value) {
  if (!value) {
    return;
  }

  try {
    await navigator.clipboard.writeText(value);
  } catch {
  }
}

function clearPlain() {
  plainText.value = "";
  updateMeta();
}

function clearTextBase64() {
  textBase64.value = "";
  updateMeta();
}

function clearImageFile() {
  imageFileInput.value = "";
  clearPreview();
}

function clearImageBase64() {
  imageBase64.value = "";
  if (previewSource === "base64" && !imageFileInput.files[0]) {
    clearPreview();
  }
  updateMeta();
}

plainText.addEventListener("input", updateMeta);
textBase64.addEventListener("input", updateMeta);
imageBase64.addEventListener("input", updateMeta);
imageFileInput.addEventListener("change", () => {
  const file = imageFileInput.files[0];
  imageUploadMeta.textContent = file ? `${file.name} / ${file.type || "image"}` : "未选择";
  if (!file) {
    clearPreview();
    return;
  }

  encodeImage();
});

textTabBtn.addEventListener("click", () => setActiveTab("text"));
imageTabBtn.addEventListener("click", () => setActiveTab("image"));

document.getElementById("encodeTextBtn").addEventListener("click", encodeText);
document.getElementById("decodeTextBtn").addEventListener("click", decodeText);
document.getElementById("copyPlainBtn").addEventListener("click", () => copyText(plainText.value));
document.getElementById("copyTextBase64Btn").addEventListener("click", () => copyText(textBase64.value));
document.getElementById("clearPlainBtn").addEventListener("click", clearPlain);
document.getElementById("clearTextBase64Btn").addEventListener("click", clearTextBase64);

document.getElementById("encodeImageBtn").addEventListener("click", encodeImage);
document.getElementById("decodeImageBtn").addEventListener("click", decodeImage);
document.getElementById("copyImageBase64Btn").addEventListener("click", () => copyText(imageBase64.value));
document.getElementById("clearImageBtn").addEventListener("click", clearImageFile);
document.getElementById("clearImageBase64Btn").addEventListener("click", clearImageBase64);

imagePreview.addEventListener("click", showLightbox);
lightbox.addEventListener("click", event => {
  if (event.target === lightbox) {
    hideLightbox();
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    hideLightbox();
  }
});

window.addEventListener("beforeunload", revokePreviewUrl);
updateMeta();
updateImageActions();
clearPreview();
