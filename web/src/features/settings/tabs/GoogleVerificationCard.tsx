import { Button } from "@hx/ui/ui/button";
import { ConfirmDialog } from "@hx/ui/ui/confirm-dialog";
import { Empty, EmptyTitle } from "@hx/ui/ui/empty";
import { Skeleton } from "@hx/ui/ui/skeleton";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import type { ChangeEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../../api/client";
import { IconGlobe, IconTrash, IconUpload } from "../../../components/icons";
import { SettingsSection } from "../SettingsControls";
import type { Toast } from "../types";

interface GoogleVerificationFile {
  filename: string;
  url: string;
}

interface GoogleVerificationCardProps {
  toast: Toast;
}

export const GoogleVerificationCard: React.FC<GoogleVerificationCardProps> = ({ toast }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<GoogleVerificationFile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<GoogleVerificationFile | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadFiles = async (): Promise<void> => {
    try {
      const result = await api.listGoogleVerificationFiles();
      setFiles(result.files);
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : "获取验证文件失败", "error");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadFiles();
  }, []);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file: File | undefined = event.target.files?.[0];
    event.target.value = "";
    if (file) setSelectedFile(file);
  };

  const handleUpload = async (): Promise<void> => {
    if (!selectedFile) return;
    setIsUploading(true);
    try {
      const result = await api.uploadGoogleVerificationFile(selectedFile);
      setSelectedFile(null);
      await loadFiles();
      toast(`验证文件已上传：${window.location.origin}${result.url}`, "success");
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : "上传失败", "error");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      await api.deleteGoogleVerificationFile(pendingDelete.filename);
      setPendingDelete(null);
      await loadFiles();
      toast("验证文件已删除", "success");
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : "删除失败", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const current: GoogleVerificationFile | undefined = files[0];

  return (
    <>
      <SettingsSection
        title="Google 站点验证"
        icon={<IconGlobe size={14} />}
        description={
          <>
            在 Google Search Console 选择「HTML 文件」方式验证站点所有权，下载生成的
            google&lt;hash&gt;.html 文件后在此上传；系统会在站点根路径公开提供该文件，供 Google
            完成验证。
          </>
        }
        contentClassName="space-y-4"
      >
        {isLoading ? (
          <Skeleton className="h-14 w-full" aria-busy="true" />
        ) : current ? (
          <div className="space-y-2">
            <div className="flex min-w-0 items-center gap-2 rounded-md border bg-muted/40 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm">{current.filename}</div>
                <a
                  href={current.url}
                  target="_blank"
                  rel="noreferrer"
                  className="break-all text-xs text-brand underline-offset-4 hover:underline"
                >
                  {window.location.origin}
                  {current.url}
                </a>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPendingDelete(current)}
                className="shrink-0"
              >
                <IconTrash size={14} /> 删除
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              验证地址需公开可访问。上传新的验证文件会替换当前文件。
            </p>
          </div>
        ) : (
          <Empty size="compact" variant="outline">
            <EmptyTitle as="p">尚未上传验证文件</EmptyTitle>
          </Empty>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t pt-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
          >
            <IconUpload size={13} /> 选择验证文件
          </Button>
          <Button
            size="sm"
            onClick={() => void handleUpload()}
            disabled={!selectedFile || isUploading}
          >
            {isUploading && <Spin size="sm" />}
            上传
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".html,text/html"
            onChange={handleFileChange}
            className="sr-only"
            aria-label="选择 Google 站点验证 HTML 文件"
          />
          {selectedFile && (
            <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
              <span className="truncate">{selectedFile.name}</span>
              <Button
                variant="link"
                size="sm"
                className="h-auto px-1"
                onClick={() => setSelectedFile(null)}
              >
                移除
              </Button>
            </span>
          )}
        </div>
      </SettingsSection>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="删除验证文件"
        description={`确定删除 ${pendingDelete?.filename ?? ""}？删除后 Google 将无法再通过该文件验证站点所有权。`}
        confirmLabel="确认删除"
        onConfirm={handleDelete}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      />
    </>
  );
};
