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

export const isCreationMaterialRoute = (route: string) => route.startsWith("/creation/materials/");

export function CreationMaterialListPage(props: Props) {
  return <CreationReferenceAssetListPage {...props} kind="MATERIAL" />;
}

export function CreationMaterialDetailPage(props: Props) {
  return <CreationReferenceAssetDetailPage {...props} kind="MATERIAL" />;
}
