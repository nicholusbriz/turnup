// Shared helper: upload an audio File to Azure Blob via a SAS URL
// issued by /api/upload-sas. Used by both the Upload tab and the
// YouTube import flow.

export type AzureUploadMeta = {
  bpm?: number;
  key?: string;
  title?: string;
  artist?: string;
};

export type AzureUploadResult = {
  uploadUrl: string;
  blobUrl: string;
  blobName: string;
  displayName: string;
};

export async function uploadAudioFileToAzure(
  audioFile: File,
  meta: AzureUploadMeta = {},
  onProgress?: (percent: number) => void
): Promise<AzureUploadResult> {
  const sasRes = await fetch("/api/upload-sas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: audioFile.name,
      bpm: meta.bpm,
      key: meta.key,
      title: meta.title,
      artist: meta.artist,
    }),
  });
  if (!sasRes.ok) throw new Error("Failed to get upload URL");
  const { uploadUrl, blobUrl, blobName, displayName } = await sasRes.json();

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.setRequestHeader("x-ms-blob-type", "BlockBlob");

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        onProgress?.(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        const detail = (xhr.responseText || "").slice(0, 300);
        reject(
          new Error(
            `Azure upload failed (HTTP ${xhr.status})${detail ? `: ${detail}` : ""}`
          )
        );
      }
    };

    xhr.onerror = () =>
      reject(
        new Error(
          "Azure upload failed — network/CORS error. Check the file isn't too large and try again."
        )
      );
    xhr.send(audioFile);
  });

  return { uploadUrl, blobUrl, blobName, displayName };
}
