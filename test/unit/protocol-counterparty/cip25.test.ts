import { describe, expect, it } from "vitest";

import {
  legacyJsonToCip25,
  rewriteCip25Url,
} from "../../../packages/protocol-counterparty/src/cip25";

describe("rewriteCip25Url", () => {
  it("rewrites IPFS and Arweave URLs through the default gateways", () => {
    expect(rewriteCip25Url("ipfs://asset/image.png")).toBe(
      "https://ipfsc.crystalsuite.com/asset/image.png",
    );
    expect(rewriteCip25Url("ar://transaction")).toBe(
      "https://arweave.net/transaction",
    );
    expect(rewriteCip25Url("ar:transaction")).toBe(
      "https://arweave.net/transaction",
    );
  });

  it("normalizes custom gateway trailing slashes", () => {
    expect(
      rewriteCip25Url("ipfs://asset", { ipfsGateway: "https://ipfs.example" }),
    ).toBe("https://ipfs.example/asset");
    expect(
      rewriteCip25Url("ipfs://asset", { ipfsGateway: "https://ipfs.example/" }),
    ).toBe("https://ipfs.example/asset");
    expect(
      rewriteCip25Url("ar:transaction", { arweaveGateway: "https://ar.example" }),
    ).toBe("https://ar.example/transaction");
    expect(
      rewriteCip25Url("ar://transaction", { arweaveGateway: "https://ar.example/" }),
    ).toBe("https://ar.example/transaction");
  });

  it("leaves non-strings and plain HTTPS URLs unchanged", () => {
    const value = { url: "ipfs://asset" };
    expect(rewriteCip25Url(value)).toBe(value);
    expect(rewriteCip25Url(42)).toBe(42);
    expect(rewriteCip25Url("https://example.com/image.png")).toBe(
      "https://example.com/image.png",
    );
  });
});

describe("legacyJsonToCip25", () => {
  it.each(["javascript:alert(1)", "  java\tscript:alert(1)"])(
    "drops an unsafe icon value: %j",
    (icon) => {
      const output = legacyJsonToCip25({
        icon,
        images: [{ type: "standard", data: "data:text/html,x" }],
        audio: [{ type: "mp3", data: "blob:audio" }],
        video: [{ type: "mp4", data: "file:///video" }],
        files: [{ type: "text", data: "vbscript:file" }],
        image_large: "javascript:large",
        image_large_hd: "data:image/png,x",
        website_alternate1: "vbscript:x",
        website_alternate2: "\nblob:x",
        website: "file:///etc/passwd",
      });

      expect(output.image).toBeUndefined();
      expect(output.images).toEqual([]);
      expect(output.audio).toEqual([]);
      expect(output.video).toEqual([]);
      expect(output.files).toEqual([]);
      expect(output.contacts).not.toContainEqual(
        expect.objectContaining({ type: "url" }),
      );
      expect(output.website).toBeUndefined();
    },
  );

  it("keeps HTTPS, rewritten gateway, and scheme-less URL values", () => {
    const output = legacyJsonToCip25({
      icon: "ipfs://icon",
      images: [
        { type: "standard", data: "https://example.com/image.png" },
        { type: "standard", data: "www.example.com/image.png" },
      ],
      audio: [{ type: "mp3", data: "ar:audio.mp3" }],
      video: [{ type: "mp4", data: "videos.example/video.mp4" }],
      files: [{ type: "text", data: "https://example.com/file.txt" }],
      website_alternate1: "ipfs://alternate",
      website_alternate2: "www.example.com/alternate",
      website: "https://example.com",
    });

    expect(output.image).toBe("https://ipfsc.crystalsuite.com/icon");
    expect(output.images.map(({ data }) => data)).toEqual([
      "https://example.com/image.png",
      "www.example.com/image.png",
      "https://ipfsc.crystalsuite.com/icon",
    ]);
    expect(output.audio[0]?.data).toBe("https://arweave.net/audio.mp3");
    expect(output.video[0]?.data).toBe("videos.example/video.mp4");
    expect(output.files[0]?.data).toBe("https://example.com/file.txt");
    expect(output.contacts).toEqual([
      { type: "url", data: "https://ipfsc.crystalsuite.com/alternate" },
      { type: "url", data: "www.example.com/alternate" },
    ]);
    expect(output.website).toBe("https://example.com");
  });
});
