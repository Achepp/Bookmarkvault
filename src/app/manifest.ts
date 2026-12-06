import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Bookmark Vault",
    short_name: "Bookmark Vault",
    description:
      "Personal digital library for saving links, images, and files backed by your Google Drive.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F4F7FC",
    theme_color: "#1D5FD6",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    share_target: {
      action: "/share-target",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        url: "url",
        files: [
          {
            name: "media",
            accept: [
              "image/jpeg",
              "image/png",
              "image/webp",
              "image/gif",
              "application/pdf",
              ".doc",
              ".docx",
              ".xls",
              ".xlsx",
              ".ppt",
              ".pptx",
              ".txt",
              ".csv",
              ".zip",
            ],
          },
        ],
      },
    },
  } as MetadataRoute.Manifest;
}
