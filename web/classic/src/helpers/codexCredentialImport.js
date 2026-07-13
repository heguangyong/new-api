/*
Copyright (C) 2025 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/

const isCredentialRecord = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const recordsFromJSONValue = (value) => {
  if (Array.isArray(value)) {
    if (!value.every(isCredentialRecord)) {
      throw new Error('凭据数组只能包含 JSON 对象');
    }
    return value;
  }
  if (!isCredentialRecord(value)) {
    throw new Error('凭据 JSON 必须是对象或数组');
  }
  if ('credentials' in value) {
    return recordsFromJSONValue(value.credentials);
  }
  return [value];
};

export const parseCodexCredentialPayload = (payload) => {
  const trimmed = payload.trim();
  if (!trimmed) {
    throw new Error('必须提供凭据 JSON');
  }

  try {
    return recordsFromJSONValue(JSON.parse(trimmed));
  } catch (error) {
    const lines = trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length <= 1) {
      throw error;
    }
    return lines.flatMap((line) => recordsFromJSONValue(JSON.parse(line)));
  }
};
