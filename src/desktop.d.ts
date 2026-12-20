declare const __POS_VERSION__: string
type PrintKind = 'receipt' | 'tags'
type Profile = { name: string; width: number; height: number; cups: boolean }
type Profiles = Record<PrintKind, Profile>
interface Window {
  pos?: {
    session(): Promise<{setup:boolean; username:string; version:string}>
    login(input:{role:string; username:string; password:string}): Promise<boolean>
    read(): string
    write(text:string): boolean
    restore(text:string): Promise<void>
    backups(): Promise<string>
    printers(): Promise<{profiles:Profiles; queues:{name:string;label:string}[]}>
    configure(value:Profiles): Promise<Profiles>
    print(kind:PrintKind): Promise<void>
    mac:boolean
  }
}
