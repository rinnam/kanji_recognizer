export type { LocalFolder, CreateFolderInput, UpdateFolderInput } from './model/types';
export {
  normalizeFolderName,
  isFolderNameTaken,
  findDuplicateSiblingIds,
  compareFolders,
  folderPath,
  rootFolderId,
  folderOptions,
} from './model/path';
export type { FolderOption } from './model/path';
