export const DEFAULT_IPFS_GATEWAY = "https://ipfsc.crystalsuite.com/";
export const DEFAULT_ARWEAVE_GATEWAY = "https://arweave.net/";

export interface Cip25Entry {
  type?: string;
  name?: string;
  size?: string;
  data: string;
  [key: string]: unknown;
}

export interface Cip25Metadata {
  asset?: unknown;
  description?: string;
  image?: string;
  website?: unknown;
  pgpsig?: unknown;
  name?: unknown;
  html?: unknown;
  owner: Record<string, unknown>;
  contacts: Cip25Entry[];
  categories: Cip25Entry[];
  social: Cip25Entry[];
  images: Cip25Entry[];
  audio: Cip25Entry[];
  video: Cip25Entry[];
  files: Cip25Entry[];
  dns: Cip25Entry[];
  [key: string]: unknown;
}

export interface Cip25Options {
  ipfsGateway?: string;
  arweaveGateway?: string;
}

type UnknownRecord = Record<string, unknown>;

const IMAGE_EXTENSIONS = new Set(["gif", "jpg", "jpeg", "png", "webp", "svg"]);
const AUDIO_EXTENSIONS = new Set(["m4a", "mp3", "wav", "ogg", "flac"]);
const VIDEO_EXTENSIONS = new Set(["mp4", "mov", "wmv", "webm"]);

function isRecord(value: unknown): value is UnknownRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function gateway(base: string): string {
  return base.endsWith("/") ? base : `${base}/`;
}

function hasAllowedUrlScheme(value: string): boolean {
  const normalized = value
    .replace(/^[\s\u0000-\u001f\u007f-\u009f]+/u, "")
    .replace(/[\t\r\n]/g, "");
  const scheme = normalized.match(/^([a-z][a-z\d+.-]*):/i)?.[1];
  return scheme === undefined || /^https?$/i.test(scheme);
}

export function rewriteCip25Url(
  value: unknown,
  options: Cip25Options = {},
): unknown {
  if (typeof value !== "string") return value;

  if (/^ipfs:\/\//i.test(value)) {
    return `${gateway(options.ipfsGateway ?? DEFAULT_IPFS_GATEWAY)}${value.replace(/^ipfs:\/\//i, "")}`;
  }
  if (/^ar:\/\//i.test(value)) {
    return `${gateway(options.arweaveGateway ?? DEFAULT_ARWEAVE_GATEWAY)}${value.replace(/^ar:\/\//i, "")}`;
  }
  if (/^ar:/i.test(value)) {
    return `${gateway(options.arweaveGateway ?? DEFAULT_ARWEAVE_GATEWAY)}${value.replace(/^ar:/i, "")}`;
  }
  return value;
}

function safeCip25Url(value: unknown, options: Cip25Options): unknown {
  const rewritten = rewriteCip25Url(value, options);
  if (typeof rewritten === "string" && !hasAllowedUrlScheme(rewritten)) return undefined;
  return rewritten;
}

function copyEntries(
  value: unknown,
  options: Cip25Options,
  rewriteUrls = false,
): Cip25Entry[] {
  if (!Array.isArray(value)) return [];

  return value.filter(isRecord).flatMap((entry) => {
    const isUrl = rewriteUrls && typeof entry.data === "string";
    const data = isUrl ? safeCip25Url(entry.data, options) : entry.data;
    return isUrl && data === undefined
      ? []
      : [{ ...entry, data: String(data ?? "") }];
  });
}

function appendUnique(entries: Cip25Entry[], entry: Cip25Entry): void {
  if (!entries.some((candidate) => candidate.data === entry.data)) {
    entries.push(entry);
  }
}

function extensionOf(value: string): string {
  try {
    const pathname = new URL(value).pathname;
    return pathname.slice(pathname.lastIndexOf(".") + 1).toLowerCase();
  } catch {
    const clean = value.split(/[?#]/, 1)[0] ?? "";
    return clean.slice(clean.lastIndexOf(".") + 1).toLowerCase();
  }
}

function mediaEntry(value: string, options: Cip25Options): Cip25Entry {
  const data = String(rewriteCip25Url(value, options));
  return { type: extensionOf(data), data };
}

function stripMarkup(value: string): string {
  return value
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .trim();
}

function pushLegacyEntry(
  output: Cip25Entry[],
  source: UnknownRecord,
  field: string,
  type: string,
): void {
  const data = source[field];
  if (data) output.push({ type, data: String(data) });
}

function pushLegacyUrl(
  output: Cip25Entry[],
  source: UnknownRecord,
  field: string,
  type: string,
  options: Cip25Options,
): void {
  const data = safeCip25Url(source[field], options);
  if (data) output.push({ type, data: String(data) });
}

function createMetadata(source: UnknownRecord, options: Cip25Options): Cip25Metadata {
  return {
    owner: {},
    contacts: copyEntries(source.contacts, options),
    categories: copyEntries(source.categories, options),
    social: copyEntries(source.social, options),
    images: copyEntries(source.images, options, true),
    audio: copyEntries(source.audio, options, true),
    video: copyEntries(source.video, options, true),
    files: copyEntries(source.files, options, true),
    dns: copyEntries(source.dns, options),
  };
}

function copyPrimaryFields(
  output: Cip25Metadata,
  source: UnknownRecord,
  options: Cip25Options,
): void {
  const image = safeCip25Url(source.icon ?? source.image, options);
  if (source.asset) output.asset = source.asset;
  if (source.description) output.description = String(source.description);
  if (source.pgpsig) output.pgpsig = source.pgpsig;
  if (source.name) output.name = source.name;
  if (typeof source.website === "string") {
    const website = safeCip25Url(source.website, options);
    if (website) output.website = website;
  } else if (source.website) {
    output.website = source.website;
  }
  if (image) {
    output.image = String(image);
    appendUnique(output.images, { type: "icon", data: String(image) });
  }
}

function copyOwner(output: Cip25Metadata, source: UnknownRecord): void {
  if (!isRecord(source.owner)) return;
  for (const field of ["name", "title", "organization"] as const) {
    if (source.owner[field]) output.owner[field] = source.owner[field];
  }
}

function copyContacts(
  output: Cip25Metadata,
  source: UnknownRecord,
  options: Cip25Options,
): void {
  if (source.contact_address_line_1) {
    const address = `${source.contact_address_line_1} ${source.contact_address_line_2 ?? ""}, ${source.contact_city ?? ""}, ${source.contact_state_province ?? ""} ${source.contact_postal_code ?? ""} ${source.contact_country ?? ""}`;
    output.contacts.push({ type: "address", data: address.replace(/\s+/g, " ").trim() });
  }
  pushLegacyEntry(output.contacts, source, "contact_email1", "email");
  pushLegacyEntry(output.contacts, source, "contact_email2", "email");
  pushLegacyEntry(output.contacts, source, "contact_phone", "phone");
  pushLegacyEntry(output.contacts, source, "contact_fax", "fax");
  pushLegacyUrl(output.contacts, source, "website_alternate1", "url", options);
  pushLegacyUrl(output.contacts, source, "website_alternate2", "url", options);
}

function copyClassifications(output: Cip25Metadata, source: UnknownRecord): void {
  pushLegacyEntry(output.categories, source, "category", "main");
  pushLegacyEntry(output.categories, source, "subcategory", "sub");
  pushLegacyEntry(output.categories, source, "category_custom", "other");
  pushLegacyEntry(output.social, source, "website_social_facebook", "facebook");
  pushLegacyEntry(output.social, source, "website_social_github", "github");
  pushLegacyEntry(output.social, source, "website_social_twitter", "twitter");
  pushLegacyEntry(output.social, source, "website_social_reddit", "reddit");
  pushLegacyEntry(output.social, source, "website_social_linkedin", "linkedin");
}

function copyLegacyImage(
  output: Cip25Metadata,
  source: UnknownRecord,
  field: "image_large" | "image_large_hd",
  type: "large" | "hires",
  options: Cip25Options,
): void {
  const data = safeCip25Url(source[field], options);
  if (!data) return;
  output.images.push({
    type,
    name: source.image_title ? String(source.image_title) : undefined,
    data: String(data),
  });
}

function copyLegacyMedia(
  output: Cip25Metadata,
  source: UnknownRecord,
  options: Cip25Options,
): void {
  copyLegacyImage(output, source, "image_large", "large", options);
  copyLegacyImage(output, source, "image_large_hd", "hires", options);
  if (typeof source.audio === "string" && safeCip25Url(source.audio, options)) {
    appendUnique(output.audio, mediaEntry(source.audio, options));
  }
  if (typeof source.video === "string" && safeCip25Url(source.video, options)) {
    appendUnique(output.video, mediaEntry(source.video, options));
  }
}

function copyDescriptionMedia(
  output: Cip25Metadata,
  description: string,
  options: Cip25Options,
): void {
  const urls = description.match(/(?:https?:\/\/|www\.)[^\s<>"']+/gi) ?? [];
  for (const rawUrl of urls) {
    const url = rawUrl.replace(/[),.;]+$/, "");
    const entry = mediaEntry(url, options);
    if (IMAGE_EXTENSIONS.has(entry.type ?? "")) appendUnique(output.images, { ...entry, type: /hires/i.test(url) ? "hires" : "standard" });
    if (AUDIO_EXTENSIONS.has(entry.type ?? "")) appendUnique(output.audio, entry);
    if (VIDEO_EXTENSIONS.has(entry.type ?? "")) appendUnique(output.video, entry);
  }
}

function copyDescription(
  output: Cip25Metadata,
  source: UnknownRecord,
  options: Cip25Options,
): void {
  const description = typeof source.description === "string" ? source.description : "";
  copyDescriptionMedia(output, description, options);
  if (source.html) output.html = source.html;
  if (!description) return;
  const decoded = description.replace(/&lt;/gi, "<").replace(/&gt;/gi, ">");
  if (/<script|<iframe|onload/gi.test(decoded)) output.html = description;
  output.description = stripMarkup(description);
}

export function legacyJsonToCip25(
  input: unknown,
  options: Cip25Options = {},
): Cip25Metadata {
  const source = isRecord(input) ? input : {};
  const output = createMetadata(source, options);
  copyPrimaryFields(output, source, options);
  copyOwner(output, source);
  copyContacts(output, source, options);
  copyClassifications(output, source);
  copyLegacyMedia(output, source, options);
  copyDescription(output, source, options);
  return output;
}
