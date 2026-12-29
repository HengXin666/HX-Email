import { Button } from "@hx/ui/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@hx/ui/ui/tabs";
import React, { useEffect, useState } from "react";
import { RecognitionRules } from "./RecognitionRules";
import { RecognitionScan } from "./RecognitionScan";

interface PlatformRecognitionDialogProps {
  open: boolean;
  onClose: () => void;
  onAccepted: () => void;
}

/** 平台智能识别: 规则维护 + 一键识别; 每次打开回到规则页 */
export const PlatformRecognitionDialog: React.FC<PlatformRecognitionDialogProps> = ({
  open,
  onClose,
  onAccepted,
}) => {
  const [tab, setTab] = useState("rules");

  useEffect(() => {
    if (open) setTab("rules");
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>平台智能识别</DialogTitle>
        </DialogHeader>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList variant="line">
            <TabsTrigger value="rules">识别规则</TabsTrigger>
            <TabsTrigger value="scan">一键识别</TabsTrigger>
          </TabsList>
          <TabsContent value="rules" forceMount className="pt-3 data-[state=inactive]:hidden">
            <RecognitionRules />
          </TabsContent>
          <TabsContent value="scan" forceMount className="pt-3 data-[state=inactive]:hidden">
            <RecognitionScan onAccepted={onAccepted} />
          </TabsContent>
        </Tabs>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
