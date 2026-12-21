import React from "react";
import type { V2PageConfig } from "../data/v2PageCatalog";
import {
  CreationReferenceAssetDetailPage,
  CreationReferenceAssetListPage,
} from "./CreationReferenceAssetPages";

type Props = {
  config: V2PageConfig;
  onNavigate: (path: string) => void;
};

export const isCreationAuthorRoute = (route: string) =>
  route.startsWith("/creation/authors/") || route.startsWith("/creation/authors/");

export function CreationAuthorListPage(props: Props) {
  return <CreationReferenceAssetListPage {...props} kind="AUTHOR_PROFILE" />;
}

export function CreationAuthorDetailPage(props: Props) {
  return <CreationReferenceAssetDetailPage {...props} kind="AUTHOR_PROFILE" />;
}
