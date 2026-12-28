import { Button } from "@hx/ui/ui/button";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { IconRefresh } from "../../../components/icons";

/** 页头的刷新按钮 */
export const RefreshButton: React.FC<{ loading: boolean; onClick: () => void }> = ({
  loading,
  onClick,
}) => (
  <Button disabled={loading} variant="outline" onClick={onClick}>
    {loading ? <Spin size="sm" /> : <IconRefresh size={14} />} 刷新
  </Button>
);
