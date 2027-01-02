/**
 * Every icon in Vellam, from Hugeicons (https://hugeicons.com, free set). Components are
 * exported under the names the views use, so a view never imports an icon library
 * directly and the set can change in one place.
 *
 * Icons size to the surrounding text (1em) unless `size` is given. `weight="fill"` or
 * "bold" draws a heavier stroke, for the active item in a menu.
 */
import * as Huge from '@hugeicons/core-free-icons';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import type { CSSProperties } from 'react';

export interface IconProps {
  readonly size?: number | string;
  /** Kept from the earlier icon set: "fill" and "bold" draw a heavier stroke. */
  readonly weight?: 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone';
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly color?: string;
  readonly 'aria-hidden'?: boolean | 'true' | 'false';
  readonly 'aria-label'?: string;
}

export type Icon = (props: IconProps) => React.JSX.Element;

function make(glyph: IconSvgElement): Icon {
  return function HugeIcon({ size = '1em', weight, className, style, color, ...aria }: IconProps) {
    return (
      <HugeiconsIcon
        icon={glyph}
        size={size}
        strokeWidth={weight === 'fill' || weight === 'bold' ? 2.2 : 1.7}
        color={color ?? 'currentColor'}
        className={['icon', className ?? ''].join(' ').trim()}
        {...(style === undefined ? {} : { style })}
        aria-hidden={aria['aria-label'] === undefined ? true : aria['aria-hidden']}
        {...(aria['aria-label'] === undefined ? {} : { 'aria-label': aria['aria-label'], role: 'img' })}
      />
    );
  };
}

// Navigation and actions
export const DownloadIcon = make(Huge.Download01Icon);
export const OpenFolderIcon = make(Huge.FolderOpenIcon);
export const PrintIcon = make(Huge.PrinterIcon);
export const BoardIcon = make(Huge.CpuIcon);
export const UndoIcon = make(Huge.Undo02Icon);
export const HouseIcon = make(Huge.Home09Icon);
export const MapTrifoldIcon = make(Huge.MapsIcon);
export const MapPinIcon = make(Huge.Location01Icon);
export const MapPinAreaIcon = make(Huge.MapsLocation01Icon);
export const NavigationArrowIcon = make(Huge.Navigation03Icon);
export const CrosshairIcon = make(Huge.CrosshairIcon);
export const CrosshairSimpleIcon = make(Huge.Target02Icon);
export const LocateIcon = make(Huge.Location06Icon);
export const MagnifyingGlassIcon = make(Huge.Search01Icon);
export const PlusIcon = make(Huge.Add01Icon);
export const MinusIcon = make(Huge.MinusSignIcon);
export const CloseIcon = make(Huge.Cancel01Icon);
export const MenuIcon = make(Huge.Menu01Icon);
export const FilterIcon = make(Huge.FilterHorizontalIcon);
export const LayersIcon = make(Huge.Layers01Icon);
export const ArrowRightIcon = make(Huge.ArrowRight01Icon);
export const ArrowLeftIcon = make(Huge.ArrowLeft01Icon);
export const ArrowUpRightIcon = make(Huge.ArrowUpRight01Icon);
export const CaretRightIcon = make(Huge.ArrowRight01Icon);
export const CaretDownIcon = make(Huge.ArrowDown01Icon);
export const ArrowsOutIcon = make(Huge.FullScreenIcon);
export const ArrowClockwiseIcon = make(Huge.RefreshIcon);
export const PlayIcon = make(Huge.PlayIcon);
export const PauseIcon = make(Huge.PauseIcon);
export const HandTapIcon = make(Huge.HandPointingRight01Icon);
export const PaperPlaneTiltIcon = make(Huge.SentIcon);
export const TrashIcon = make(Huge.Delete02Icon);
export const CheckIcon = make(Huge.Tick02Icon);
export const CheckCircleIcon = make(Huge.CheckmarkCircle02Icon);
export const SealCheckIcon = make(Huge.SecurityCheckIcon);
export const KeyboardShortcutIcon = make(Huge.KeyboardIcon);
export const CommandKeyIcon = make(Huge.CommandIcon);

// Weather, water and land
export const CloudRainIcon = make(Huge.CloudBigRainIcon);
export const CloudLightningIcon = make(Huge.CloudAngledRainZapIcon);
export const CloudSlashIcon = make(Huge.WifiOff01Icon);
export const DropIcon = make(Huge.DropletIcon);
export const DropHalfBottomIcon = make(Huge.DropletIcon);
export const WavesIcon = make(Huge.WavesIcon);
export const TsunamiIcon = make(Huge.TsunamiIcon);
export const MountainsIcon = make(Huge.MountainIcon);
export const TreeEvergreenIcon = make(Huge.Tree06Icon);
export const RoadHorizonIcon = make(Huge.Road01Icon);
export const CubeIcon = make(Huge.CubeIcon);

// Alerts, safety and rescue
export const WarningIcon = make(Huge.Alert02Icon);
export const EyeIcon = make(Huge.ViewIcon);
export const WarningDiamondIcon = make(Huge.AlertDiamondIcon);
export const SirenIcon = make(Huge.SirenIcon);
export const LifebuoyIcon = make(Huge.LifebuoyIcon);
export const AmbulanceIcon = make(Huge.AmbulanceIcon);
export const FirstAidKitIcon = make(Huge.FirstAidKitIcon);
export const ShieldCheckIcon = make(Huge.ShieldUserIcon);
export const HandHeartIcon = make(Huge.HandHeartIcon);
export const BellIcon = make(Huge.Notification03Icon);
export const MegaphoneIcon = make(Huge.Megaphone01Icon);

// Communication and devices
export const PhoneIcon = make(Huge.Call02Icon);
export const PhoneCallIcon = make(Huge.CallRinging01Icon);
export const ChatTextIcon = make(Huge.BubbleChatIcon);
export const WhatsappLogoIcon = make(Huge.WhatsappIcon);
export const DeviceMobileIcon = make(Huge.SmartPhone01Icon);
export const BroadcastIcon = make(Huge.Radio02Icon);
export const BluetoothIcon = make(Huge.BluetoothIcon);
export const RadioTowerIcon = make(Huge.RadioTowerIcon);
export const RadioReceiverIcon = make(Huge.RadioReceiverIcon);
export const PhoneSyncIcon = make(Huge.ComputerPhoneSyncIcon);
export const TapIcon = make(Huge.Tap01Icon);
export const FlowIcon = make(Huge.Flowchart01Icon);
export const ApiGatewayIcon = make(Huge.ApiGatewayIcon);
export const CloudServerIcon = make(Huge.CloudServerIcon);
export const QueueIcon = make(Huge.Queue01Icon);
export const OperatorIcon = make(Huge.HeadsetIcon);
export const WardIcon = make(Huge.Building03Icon);
export const ComputerUserIcon = make(Huge.ComputerUserIcon);
export const WifiHighIcon = make(Huge.Wifi01Icon);
export const WifiSlashIcon = make(Huge.WifiOff01Icon);
export const BatteryLowIcon = make(Huge.BatteryLowIcon);
export const CameraIcon = make(Huge.Camera01Icon);
export const CarProfileIcon = make(Huge.Car01Icon);

// People, knowledge and settings
export const ResidentIcon = make(Huge.UserIcon);
export const UsersThreeIcon = make(Huge.UserGroupIcon);
export const KeyIcon = make(Huge.Key01Icon);
export const BookOpenTextIcon = make(Huge.BookOpen01Icon);
export const TutorialIcon = make(Huge.GraduationScrollIcon);
export const HelpIcon = make(Huge.HelpCircleIcon);
export const ClockIcon = make(Huge.Clock01Icon);
export const ClockCounterClockwiseIcon = make(Huge.HistoryIcon);
export const ChartBarIcon = make(Huge.Analytics01Icon);
export const DashboardIcon = make(Huge.DashboardSquare01Icon);
export const DatabaseIcon = make(Huge.DatabaseIcon);
export const ScalesIcon = make(Huge.JusticeScale01Icon);
export const BroomIcon = make(Huge.CleanIcon);
export const TranslateIcon = make(Huge.TranslateIcon);
export const SunIcon = make(Huge.Sun01Icon);
export const MoonIcon = make(Huge.Moon02Icon);
