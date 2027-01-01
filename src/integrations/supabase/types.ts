export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      aliases: {
        Row: {
          created_at: string
          edit_key_hash: string
          name: string
          target: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edit_key_hash: string
          name: string
          target: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          edit_key_hash?: string
          name?: string
          target?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aliases_target_fkey"
            columns: ["target"]
            isOneToOne: false
            referencedRelation: "pastes"
            referencedColumns: ["id"]
          },
        ]
      }
      image_versions: {
        Row: {
          content_hash: string
          created_at: string
          ext: string
          height: number | null
          image_id: string
          mime_type: string
          size_bytes: number
          storage_path: string
          version: number
          width: number | null
        }
        ComputedFields: never
        Insert: {
          content_hash: string
          created_at?: string
          ext: string
          height?: number | null
          image_id: string
          mime_type: string
          size_bytes: number
          storage_path: string
          version: number
          width?: number | null
        }
        Update: {
          content_hash?: string
          created_at?: string
          ext?: string
          height?: number | null
          image_id?: string
          mime_type?: string
          size_bytes?: number
          storage_path?: string
          version?: number
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "image_versions_image_id_fkey"
            columns: ["image_id"]
            isOneToOne: false
            referencedRelation: "images"
            referencedColumns: ["id"]
          },
        ]
      }
      images: {
        Row: {
          content_hash: string
          created_at: string
          edit_key_hash: string | null
          ext: string
          height: number | null
          id: string
          mime_type: string
          size_bytes: number
          storage_path: string
          version: number
          width: number | null
        }
        ComputedFields: never
        Insert: {
          content_hash: string
          created_at?: string
          edit_key_hash?: string | null
          ext: string
          height?: number | null
          id: string
          mime_type: string
          size_bytes: number
          storage_path: string
          version?: number
          width?: number | null
        }
        Update: {
          content_hash?: string
          created_at?: string
          edit_key_hash?: string | null
          ext?: string
          height?: number | null
          id?: string
          mime_type?: string
          size_bytes?: number
          storage_path?: string
          version?: number
          width?: number | null
        }
        Relationships: []
      }
      pack_items: {
        Row: {
          created_at: string
          file: string
          image_id: string
          pack_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file: string
          image_id: string
          pack_id: string
        }
        Update: {
          created_at?: string
          file?: string
          image_id?: string
          pack_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pack_items_image_id_fkey"
            columns: ["image_id"]
            isOneToOne: false
            referencedRelation: "images"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pack_items_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
        ]
      }
      packs: {
        Row: {
          created_at: string
          edit_key_hash: string
          id: string
          name: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edit_key_hash: string
          id: string
          name: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          edit_key_hash?: string
          id?: string
          name?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      paste_versions: {
        Row: {
          content: string
          content_hash: string
          created_at: string
          paste_id: string
          size_bytes: number
          version: number
        }
        ComputedFields: never
        Insert: {
          content: string
          content_hash: string
          created_at?: string
          paste_id: string
          size_bytes: number
          version: number
        }
        Update: {
          content?: string
          content_hash?: string
          created_at?: string
          paste_id?: string
          size_bytes?: number
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "paste_versions_paste_id_fkey"
            columns: ["paste_id"]
            isOneToOne: false
            referencedRelation: "pastes"
            referencedColumns: ["id"]
          },
        ]
      }
      pastes: {
        Row: {
          content: string
          content_hash: string
          created_at: string
          edit_key_hash: string | null
          id: string
          language: string | null
          line_count: number | null
          preview: string | null
          size_bytes: number
          title: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          content: string
          content_hash: string
          created_at?: string
          edit_key_hash?: string | null
          id: string
          language?: string | null
          line_count?: number | null
          preview?: string | null
          size_bytes: number
          title?: string | null
          version?: number
        }
        Update: {
          content?: string
          content_hash?: string
          created_at?: string
          edit_key_hash?: string | null
          id?: string
          language?: string | null
          line_count?: number | null
          preview?: string | null
          size_bytes?: number
          title?: string | null
          version?: number
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          bucket: string
          hits: number
          ip: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          hits?: number
          ip: string
          window_start: string
        }
        Update: {
          bucket?: string
          hits?: number
          ip?: string
          window_start?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_image: {
        Args: {
          _content_hash: string
          _edit_key_hash: string
          _ext: string
          _height: number
          _id: string
          _mime_type: string
          _size_bytes: number
          _storage_path: string
          _width: number
        }
        Returns: undefined
      }
      create_pack: {
        Args: {
          _edit_key_hash: string
          _id: string
          _items: Json
          _name: string
        }
        Returns: undefined
      }
      create_paste: {
        Args: {
          _content: string
          _content_hash: string
          _edit_key_hash: string
          _id: string
          _language: string
          _line_count: number
          _preview: string
          _size_bytes: number
          _title: string
        }
        Returns: undefined
      }
      hit_rate_limit: {
        Args: {
          _bucket: string
          _ip: string
          _max: number
          _window_seconds: number
        }
        Returns: boolean
      }
      update_image: {
        Args: {
          _content_hash: string
          _edit_key_hash: string
          _ext: string
          _height: number
          _id: string
          _mime_type: string
          _size_bytes: number
          _storage_path: string
          _width: number
        }
        Returns: number
      }
      update_pack: {
        Args: { _edit_key_hash: string; _id: string; _items: Json }
        Returns: number
      }
      update_paste: {
        Args: {
          _content: string
          _content_hash: string
          _edit_key_hash: string
          _id: string
          _line_count: number
          _preview: string
          _size_bytes: number
        }
        Returns: number
      }
      void_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      void_uptime: { Args: Record<PropertyKey, never>; Returns: number }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
