import {
  BlobSASPermissions,
  BlobServiceClient,
  generateBlobSASQueryParameters,
  StorageSharedKeyCredential,
} from "@azure/storage-blob";

const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
const containerName = process.env.AZURE_STORAGE_CONTAINER ?? "music";

if (!connectionString) {
  throw new Error(
    "AZURE_STORAGE_CONNECTION_STRING is not set in .env.local"
  );
}

const blobServiceClient =
  BlobServiceClient.fromConnectionString(connectionString);

export function getContainerName() {
  return containerName;
}

/**
 * Generates a short-lived SAS URL the browser can PUT a file to directly.
 */
export function getUploadSasUrl(blobName: string): {
  uploadUrl: string;
  blobUrl: string;
} {
  const containerClient = blobServiceClient.getContainerClient(containerName);
  const blockBlobClient = containerClient.getBlockBlobClient(blobName);

  const startsOn = new Date();
  const expiresOn = new Date(startsOn.getTime() + 15 * 60 * 1000); // 15 min

  const sasToken = generateBlobSASQueryParameters(
    {
      containerName,
      blobName,
      permissions: BlobSASPermissions.parse("cw"), // create + write
      startsOn,
      expiresOn,
      contentType: "application/octet-stream",
    },
    blockBlobClient.credential as StorageSharedKeyCredential
  ).toString();

  return {
    uploadUrl: `${blockBlobClient.url}?${sasToken}`,
    blobUrl: blockBlobClient.url,
  };
}

export async function deleteBlob(blobName: string): Promise<void> {
  const containerClient = blobServiceClient.getContainerClient(containerName);
  const blockBlobClient = containerClient.getBlockBlobClient(blobName);
  await blockBlobClient.deleteIfExists();
}

/**
 * Generates a read SAS URL for playing back a stored track.
 */
export function getReadSasUrl(blobName: string): string {
  const containerClient = blobServiceClient.getContainerClient(containerName);
  const blockBlobClient = containerClient.getBlockBlobClient(blobName);

  const startsOn = new Date();
  const expiresOn = new Date(startsOn.getTime() + 60 * 60 * 1000); // 1 hour

  const sasToken = generateBlobSASQueryParameters(
    {
      containerName,
      blobName,
      permissions: BlobSASPermissions.parse("r"), // read
      startsOn,
      expiresOn,
    },
    blockBlobClient.credential as StorageSharedKeyCredential
  ).toString();

  return `${blockBlobClient.url}?${sasToken}`;
}
