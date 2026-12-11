<?php

namespace Klxm\Maps;

/** Map profile from code – registered with #[AsMapsProfile('name')] */
interface MapsProfile
{
    /** Sets the attributes of the profile, like the fluent MapBuilder (Maps::map()) */
    public function configure(MapsProfileBuilder $p): void;
}
