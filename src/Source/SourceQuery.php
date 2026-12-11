<?php

namespace Klxm\Maps\Source;

use InvalidArgumentException;

use function implode;
use function in_array;

/**
 * SELECT of a source: only the configured table and the columns of its mapping, every identifier escaped, every
 * value bound as parameter. Pure – the escaping of identifiers comes from the caller (core: Sql::escapeIdentifier).
 */
final class SourceQuery
{
    /**
     * @param list<string> $tableColumns real columns of the table (checked against the mapping)
     * @param callable(string): string $escapeIdentifier
     * @return array{0: string, 1: list<string|int|float>} SQL and parameters
     */
    public static function build(Source $source, array $tableColumns, callable $escapeIdentifier): array
    {
        $problems = $source->problems($tableColumns);
        if ([] !== $problems) {
            throw new InvalidArgumentException('Source "' . $source->name . '" is not usable: ' . implode(', ', $problems));
        }
        $columns = $source->columns();
        if (in_array('id', $tableColumns, true) && !in_array('id', $columns, true)) {
            $columns[] = 'id';
        }
        $select = implode(', ', array_map(static fn (string $c): string => $escapeIdentifier($c), $columns));
        $sql = 'SELECT ' . $select . ' FROM ' . $escapeIdentifier($source->table);

        $conditions = [];
        $params = [];
        // places without a position are skipped right in the database
        if ('' !== $source->location) {
            $conditions[] = $escapeIdentifier($source->location) . ' IS NOT NULL';
            $conditions[] = $escapeIdentifier($source->location) . " != ''";
        } else {
            $conditions[] = $escapeIdentifier($source->lat) . ' IS NOT NULL';
            $conditions[] = $escapeIdentifier($source->lng) . ' IS NOT NULL';
        }
        foreach ($source->where as [$column, $operator, $value]) {
            // the operator comes from the whitelist Source::OPERATORS
            $conditions[] = $escapeIdentifier($column) . ' ' . $operator . ' ?';
            $params[] = $value;
        }
        $sql .= ' WHERE ' . implode(' AND ', $conditions);
        if ('' !== $source->order) {
            $parts = explode(' ', $source->order);
            $sql .= ' ORDER BY ' . $escapeIdentifier($parts[0]) . ('DESC' === ($parts[1] ?? '') ? ' DESC' : ' ASC');
        }
        $sql .= ' LIMIT ' . $source->limit;

        return [$sql, $params];
    }
}
