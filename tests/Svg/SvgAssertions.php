<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests\Svg;

use DOMDocument;
use DOMXPath;
use PHPUnit\Framework\Assert;

/** Checks shared by the SVG tests: well-formed, CSP-clean (no style attributes, no scripts, no event handlers) */
final class SvgAssertions
{
    public static function parse(string $svg): DOMXPath
    {
        $doc = new DOMDocument();
        Assert::assertTrue(@$doc->loadXML($svg), 'SVG is well-formed XML');
        Assert::assertSame('svg', $doc->documentElement?->localName);
        Assert::assertSame('http://www.w3.org/2000/svg', $doc->documentElement?->namespaceURI);
        $xpath = new DOMXPath($doc);
        $xpath->registerNamespace('s', 'http://www.w3.org/2000/svg');
        Assert::assertSame(0, $xpath->query('//@style')->length, 'no style attributes');
        Assert::assertSame(0, $xpath->query('//s:script|//s:foreignObject')->length, 'no scripts');
        foreach ($xpath->query('//@*') as $attr) {
            Assert::assertStringStartsNotWith('on', strtolower($attr->nodeName), 'no event handlers');
        }

        return $xpath;
    }
}
