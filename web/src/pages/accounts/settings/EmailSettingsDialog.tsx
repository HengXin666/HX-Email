import { Button } from "@hx/ui/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Spin } from "@hx/ui/ui/spin";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@hx/ui/ui/tabs";
import { SettingsCredentialsTab } from "./SettingsCredentialsTab";
import { SettingsInfoTab } from "./SettingsInfoTab";
import { useEmailSettings } from "./useEmailSettings";

interface EmailSettingsDialogProps {
  emailId: number | null;
  onClose: () => void;
  onPoolChanged?: () => void | Promise<void>;
}

function SettingsBody({
  emailId,
  onClose,
  onPoolChanged,
}: EmailSettingsDialogProps & { emailId: number }): React.JSX.Element {
  const state = useEmailSettings(emailId, onClose, onPoolChanged);
  const { email } = state;
  return (
    <>
      {email && (
        <Tabs defaultValue="info">
          <TabsList variant="line" className="mb-2">
            <TabsTrigger value="info">信息</TabsTrigger>
            <TabsTrigger value="credentials">凭证</TabsTrigger>
          </TabsList>
          <TabsContent value="info">
            <SettingsInfoTab state={state} email={email} />
          </TabsContent>
          <TabsContent value="credentials">
            <SettingsCredentialsTab state={state} email={email} />
          </TabsContent>
        </Tabs>
      )}
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          取消
        </Button>
        <Button disabled={state.saving} onClick={() => void state.save()}>
          {state.saving && <Spin size="sm" />}
          保存
        </Button>
      </DialogFooter>
    </>
  );
}

export function EmailSettingsDialog(props: EmailSettingsDialogProps): React.JSX.Element {
  const { emailId, onClose } = props;
  return (
    <Dialog open={emailId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>邮箱设置</DialogTitle>
        </DialogHeader>
        {emailId !== null && <SettingsBody key={emailId} {...props} emailId={emailId} />}
      </DialogContent>
    </Dialog>
  );
}
