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

export const isCreationIpRoute = (route: string) => route.startsWith("/creation/ips/");

export function CreationIpListPage(props: Props) {
  return <CreationReferenceAssetListPage {...props} kind="IP_ROLE" />;
}

export function CreationIpDetailPage(props: Props) {
  return <CreationReferenceAssetDetailPage {...props} kind="IP_ROLE" />;
}
