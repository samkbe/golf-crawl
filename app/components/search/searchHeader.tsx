// The logo. (The state switcher comes back when there's more than one state.)

import Image from "next/image";
import logo from "@/app/logo.png";

export function SearchHeader() {
	return (
		<header className="flex h-14 items-center px-4 md:h-auto md:px-0 md:py-5">
			<Image src={logo} alt="ATX Tee Times" className="h-10 w-auto object-contain md:h-16" priority />
		</header>
	);
}
